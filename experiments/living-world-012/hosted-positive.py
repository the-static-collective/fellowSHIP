"""Provider-verified Harbor acceptance for three operator-controlled test aliases.
Requires provisioned isolated Harbor; registration closed; pre-enroll named
accounts through Neon Admin. Sends one requested OTP per approved alias.
No credentials, tokens, email codes, or raw invitation links enter the receipt.
"""
import base64, hashlib, time, http.cookiejar, json, os, sys, urllib.request as u, urllib.error, uuid, getpass, concurrent.futures
AUTH=os.environ['HARBOR_AUTH_URL'].rstrip('/')
API=os.environ['HARBOR_DATA_URL'].rstrip('/')
ORIGIN='http://localhost:8765'
ROLES=('sender','recipient','outsider')
assert os.environ.get('HARBOR_VERIFIED_TEST')=='isolated-pilot-only'
emails=[os.environ['HARBOR_'+role.upper()+'_EMAIL'] for role in ROLES]
assert len(set(emails))==3
def request(opener,url,method='GET',body=None,headers=None):
    h={'Origin':ORIGIN,'Content-Type':'application/json',**(headers or {})}
    req=u.Request(url,data=json.dumps(body).encode() if body is not None else None,headers=h,method=method)
    try:
        with opener.open(req,timeout=25) as r:
            raw=r.read();return r.status,json.loads(raw) if raw else None,dict(r.headers)
    except urllib.error.HTTPError as e:
        raw=e.read()
        try: data=json.loads(raw)
        except ValueError: data=None
        return e.code,data,dict(e.headers)
def check(name,ok,result=None):
    print(('PASS ' if ok else 'FAIL ')+name+(f' ({result})' if result is not None else ''),flush=True)
    if not ok: raise RuntimeError(name)
def status(name,res,expected):
    code,data,_=res
    check(name,code in expected,code)
    return data
def denied(name,res):
    check(name,res[0]>=400,res[0])
def api(a,path,method='GET',body=None,profile='public',prefer='return=representation',token=None):
    op,uid,jwt=a
    return request(op,API+path,method,body,{'Authorization':'Bearer '+(jwt if token is None else token),'Accept-Profile':profile,'Content-Profile':profile,'Prefer':prefer})
def auth_request(op,path,body=None):
    return request(op,AUTH+path,'GET' if body is None else 'POST',body)
def send_otp(email,role):
    op=u.build_opener(u.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    status('OTP requested '+role,auth_request(op,'/email-otp/send-verification-otp',{'email':email,'type':'sign-in'}),(200,201))
    return op
def sign_in(op,email,role):
    otp=getpass.getpass('Enter '+role+' OTP: ')
    status('provider OTP sign-in '+role,auth_request(op,'/sign-in/email-otp',{'email':email,'otp':otp}),(200,201))
    code,x,h=auth_request(op,'/get-session')
    check('verified provider session '+role,code==200 and isinstance(x,dict) and bool(x.get('user',{}).get('id')) and x['user'].get('emailVerified') is True,code)
    jwt=next((v for k,v in h.items() if k.lower()=='set-auth-jwt'),None)
    if not jwt: jwt=status('provider JWT '+role,auth_request(op,'/token'),(200,))['token']
    assert jwt.count('.')==2
    claims=json.loads(base64.urlsafe_b64decode(jwt.split('.')[1]+'===').decode())
    check('JWT subject matches session '+role,claims.get('sub')==x['user']['id'])
    ac=(op,x['user']['id'],jwt)
    code,actor,_=api(ac,'/rpc/actor','POST',{},profile='living_world')
    print('Actor diagnostic '+role+': '+json.dumps({'http':code,'type':type(actor).__name__,'null':actor is None,'matches':actor==ac[1],'list':isinstance(actor,list),'keys':list(actor) if isinstance(actor,dict) else None}),flush=True)
    return ac
def room(ac,role):
    cid=str(uuid.uuid4())
    status('community '+role,api(ac,'/communities','POST',{'id':cid,'name':'Verified Harbor fixture '+role,'created_by':ac[1]},prefer='return=minimal'),(201,))
    return status('room '+role,api(ac,'/rpc/create_fellowship_room','POST',{'p_community':cid,'p_name':'Verified Harbor fixture '+role}),(200,))
def rpc(ac,fn,body,profile='living_world'): return api(ac,'/rpc/'+fn,'POST',body,profile=profile)
def body(title):
    return json.dumps({'title':title,'method':'Check two clean fixture inputs and compare output.','check':'Independently reproduce the comparison.','origin':'waseca','kind':'method','authority':'NONE','status':'OWNER_REPORTED_METHOD'},sort_keys=True,separators=(',',':'))
def send_payload(g,n,b):return {'g':g,'request_nonce':n,'expected_digest':'sha256:'+hashlib.sha256(b.encode()).hexdigest(),'canonical_body':b}
def accept(accts):
    a,z,o=accts
    check('three distinct subjects',len({x[1] for x in accts})==3)
    for i,ac in enumerate(accts):
        actor=status('verified actor '+ROLES[i],rpc(ac,'actor',{}),(200,))
        check('actor matches provider subject '+ROLES[i],actor==ac[1])
    ra,rz,ro=[room(ac,role) for ac,role in zip(accts,ROLES)]
    for ac,role,own in zip(accts,ROLES,(ra,rz,ro)):
        visible=status('room read '+role,api(ac,'/rooms?select=id'),(200,))
        check('independent room isolation '+role,({v['id'] for v in visible}&{ra,rz,ro})=={own})
    denied('direct membership add refused',api(a,'/room_members','POST',{'room_id':ra,'user_id':o[1],'role':'viewer'},prefer='return=minimal'))
    inv=status('bound invite issue',rpc(a,'issue_room_invite',{'p_room':ra,'p_role':'viewer','p_target_email':emails[1]},profile='public'),(200,))
    denied('wrong recipient refused',rpc(o,'redeem_room_invite',{'p_token':inv},profile='public'))
    val=status('intended recipient redeems',rpc(z,'redeem_room_invite',{'p_token':inv},profile='public'),(200,))
    check('correct invitation room',val==ra)
    denied('invite replay refused',rpc(z,'redeem_room_invite',{'p_token':inv},profile='public'))
    denied('source cannot self-admit gate',rpc(a,'open_gate',{'src':ra,'dst':rz}))
    g=status('destination opens gate',rpc(z,'open_gate',{'src':ra,'dst':rz}),(200,))
    source=os.environ.get('HARBOR_FRUIT_INPUT')
    if source:
        with open(source,encoding='utf8') as f: original=json.load(f)
        assert original['schema']=='reclamation.travelling-fruit/v1'
        b=json.dumps(original['body'],sort_keys=True,separators=(',',':'),ensure_ascii=False)
        assert original['digest']=='sha256:'+hashlib.sha256(b.encode()).hexdigest()
    else: b=body('Synthetic verified method')
    payload=send_payload(g,str(uuid.uuid4()),b)
    denied('outsider cannot send',rpc(o,'send_fruit',payload))
    denied('tampered digest refused',rpc(a,'send_fruit',{**payload,'expected_digest':'sha256:'+'0'*64}))
    # separate HTTPS requests; provider may pool DB connections, so do not claim
    # proof of distinct DB connection contention. Use separate HTTP openers.
    def one(_):
        fresh=(u.build_opener(),a[1],a[2]);return rpc(fresh,'send_fruit',payload)
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        results=list(pool.map(one,range(8)))
    first=[{'status':x[0],'code':x[1].get('code') if isinstance(x[1],dict) else None} for x in results]
    print('Concurrent first responses: '+json.dumps(first),flush=True)
    # Real separate HTTP requests may receive a database uniqueness or transient
    # transaction conflict. Retry ONLY that exact idempotent request; do not
    # retry authority/validation refusals or change the nonce.
    for i,x in enumerate(results):
        if x[0]==200: continue
        code=x[1].get('code') if isinstance(x[1],dict) else None
        if code not in ('23505','40001','40P01'): continue
        for attempt in range(3):
            time.sleep(.15*(2**attempt))
            results[i]=one(i)
            if results[i][0]==200: break
            code=results[i][1].get('code') if isinstance(results[i][1],dict) else None
            if code not in ('23505','40001','40P01'): break
    check('eight HTTP requests converge after bounded retry',all(x[0]==200 for x in results),[x[0] for x in results])
    parcel=results[0][1];check('one parcel identity',isinstance(parcel,str) and len({x[1] for x in results})==1)
    denied('changed payload on same nonce refused',rpc(a,'send_fruit',send_payload(g,payload['request_nonce'],body('Different method'))))
    for ac,role in [(a,'sender'),(z,'recipient'),(o,'outsider')]:
        rows=status('parcel read '+role,api(ac,'/parcels?select=id,digest,body_text&gate_id=eq.'+g,profile='living_world'),(200,))
        check('parcel scoped '+role,rows==[] if role=='outsider' else len(rows)==1 and rows[0]['id']==parcel and rows[0]['body_text']==b and rows[0]['digest']==payload['expected_digest'])
    denied('sender cannot decide',rpc(a,'decide_fruit',{'p':parcel,'choice':'KEPT'}))
    denied('outsider cannot decide',rpc(o,'decide_fruit',{'p':parcel,'choice':'KEPT'}))
    kept=status('recipient keeps method',rpc(z,'decide_fruit',{'p':parcel,'choice':'KEPT'}),(200,))
    check('KEPT decision',kept=='KEPT')
    denied('decision reversal refused',rpc(z,'decide_fruit',{'p':parcel,'choice':'DECLINED'}))
    check('destination revokes gate',status('revoke gate',rpc(z,'revoke_gate',{'g':g}),(200,)) is True)
    denied('fresh send after revocation refused',rpc(a,'send_fruit',send_payload(g,str(uuid.uuid4()),body('New after revocation'))))
    denied('malformed JWT rejected',api(a,'/parcels?select=id',profile='living_world',token='e30.e30.invalid'))
    export={'schema':'reclamation.travelling-fruit/v1','body':json.loads(b),'digest':payload['expected_digest']}
    path=os.environ.get('HARBOR_FRUIT_EXPORT','verified-fruit.json')
    with open(path,'w',encoding='utf8') as f:json.dump(export,f,ensure_ascii=False,indent=2)
    print('PASS exported independently verified synthetic fruit; test identities and parcel are NOT human outcomes.',flush=True)
if __name__=='__main__':
    accts=[]
    try:
        # Request only one OTP at a time to avoid expiry or provider mail rate limits.
        for role,email in zip(ROLES,emails):
            op=send_otp(email,role)
            accts.append(sign_in(op,email,role))
        accept(accts)
    finally:
        for op,_,_ in accts:
            try: auth_request(op,'/sign-out',{})
            except Exception: pass
