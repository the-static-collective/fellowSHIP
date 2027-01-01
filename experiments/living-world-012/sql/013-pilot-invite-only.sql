-- Applies only to a freshly created Harbor pilot following native 001–005
-- and 012. Preserve original read/update/leave and invite redemption.
-- A room owner cannot force a third party into the room via direct INSERT.
revoke insert on public.room_members from authenticated;
