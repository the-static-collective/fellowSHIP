"""Hosted staging provider witness only. Run on isolated pilot with synthetic accounts.
No verification emails, real identities, privileged SQL or saved credentials.
Operator must restore require-email-verification and disable-signup immediately.
"""
import urllib.request as u, urllib.error, http.cookiejar, json, secrets, uuid, time, os
AUTH=os.environ["HARBOR_AUTH_URL"].rstrip("/")
API=os.environ["HARBOR_DATA_URL"].rstrip("/")
ORIGIN="http://localhost:8765"
assert os.environ.get("HARBOR_ALLOW_SYNTHETIC_SIGNUP")=="isolated-pilot-only"
def request(opener,url,method="GET",body=None,headers=None):
    h={"Origin":ORIGIN,"Content-Type":"application/json",**(headers or {})}
    req=u.Request(url,data=json.dumps(body).encode() if body is not None else None,headers=h,method=method)
    try:
        with opener.open(req,timeout=20) as r:
            raw=r.read();return r.status,json.loads(raw) if raw else None,dict(r.headers)
    except urllib.error.HTTPError as e:
        raw=e.read();return e.code,json.loads(raw) if raw else None,dict(e.headers)
def show(name,expect,actual):
    print(name,actual,flush=True);assert expect(actual),name
def signup(i):
    op=u.build_opener(u.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    email=f"harbor-fixture-{uuid.uuid4().hex[:12]}@example.com"
    password=secrets.token_urlsafe(32)
    status,x,_=request(op,AUTH+"/sign-up/email","POST",{"name":f"Synthetic Harbor {i}","email":email,"password":password})
    show("provider signup",lambda y:y in (200,201),status)
    status,x,h=request(op,AUTH+"/get-session")
    show("provider session",lambda y:y==200,status)
    user=x.get("user",{}) if isinstance(x,dict) else {}
    if not user.get("id"):
        status,x,h=request(op,AUTH+"/sign-in/email","POST",{"email":email,"password":password})
        show("provider signin",lambda y:y==200,status)
        status,x,h=request(op,AUTH+"/get-session")
        user=x.get("user",{})
    assert user.get("id") and user.get("emailVerified") is False
    jwt=next((v for k,v in h.items() if k.lower()=="set-auth-jwt"),None)
    if not jwt:
        status,x,_=request(op,AUTH+"/token");assert status==200
        jwt=x["token"]
    assert jwt.count(".")==2
    return op,user["id"],jwt
def api(a,path,method="GET",body=None,profile="public",token=None,prefer="return=representation"):
    op,uid,jwt=a
    return request(op,API+path,method,body,{"Authorization":"Bearer "+(token or jwt),("Content-Profile" if method!="GET" else "Accept-Profile"):profile,"Prefer":prefer})
accts=[]
try:
    accts.append(signup(1));accts.append(signup(2))
    assert accts[0][1]!=accts[1][1]
    for ac in accts:
        status,x,_=api(ac,"/rpc/actor","POST",{},profile="living_world")
        show("signed unverified actor refused",lambda y:y in (200,204) and x is None,status)
        status,x,_=api(ac,"/parcels?select=id","GET",profile="living_world")
        show("signed unverified parcel list empty",lambda y:y==200 and x==[],status)
    # Genuine signed sessions, separate room identities; the inherited public scope
    # is exercised only on synthetic data. Harbor write must refuse unverified actors.
    a,b=accts
    ra=[]
    for ac in accts:
        cid=str(uuid.uuid4())
        status,x,_=api(ac,"/communities","POST",{"id":cid,"name":"Synthetic Harbor Test","created_by":ac[1]},prefer="return=minimal")
        if status!=201: print("community refusal", x.get("code"), x.get("message"),flush=True)
        show("native community creation",lambda y:y==201,status)
        status,x,_=api(ac,"/rpc/create_fellowship_room","POST",{"p_community":cid,"p_name":"Synthetic Harbor Room"})
        show("native room creation",lambda y:y==200,status);ra.append(x)
    for ac,own,other in ((a,ra[0],ra[1]),(b,ra[1],ra[0])):
        status,x,_=api(ac,"/rooms?select=id")
        show("signed room isolation",lambda y:y==200 and [r["id"] for r in x]==[own],status)
        status,x,_=api(ac,"/rpc/open_gate","POST",{"src":other,"dst":own},profile="living_world")
        show("unverified signed gate refused",lambda y:y>=400,status)
    status,x,_=api(a,"/rooms?select=id",token="e30.e30.invalid")
    show("forged JWT refused",lambda y:y==401,status)
    print("PASS real signed-session isolation and unverified refusals; no verified account or Harbor parcel claimed.")
finally:
    for ac in accts:
        try: request(ac[0],AUTH+"/sign-out","POST",{})
        except Exception: pass
