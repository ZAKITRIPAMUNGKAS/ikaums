-- Run with psql -v ON_ERROR_STOP=1 against an isolated database with the portal migrations applied.
begin;

insert into auth.users (id, email, email_confirmed_at) values
  ('77777777-7777-4777-8777-777777777771', 'whatsapp-test-admin@example.test', now()),
  ('77777777-7777-4777-8777-777777777772', 'whatsapp-test-member@example.test', now());
insert into public.portal_admins (user_id) values ('77777777-7777-4777-8777-777777777771');
insert into public.pendaftar (id, nama_lengkap, angkatan, prodi, wilayah, whatsapp, email, status) values
  ('77777777-7777-4777-8777-777777777773', 'WhatsApp test', 2000, 'Test', 'Test', '0812-3456-7890', 'whatsapp-test-member@example.test', 'disetujui'),
  ('77777777-7777-4777-8777-777777777774', 'Invalid phone test', 2000, 'Test', 'Test', '0621234', null, 'disetujui'),
  ('77777777-7777-4777-8777-777777777775', 'Pending test', 2000, 'Test', 'Test', '081234567899', null, 'menunggu');

do $$
declare
  admin_id constant uuid := '77777777-7777-4777-8777-777777777771';
  email_user constant uuid := '77777777-7777-4777-8777-777777777772';
  member_id constant uuid := '77777777-7777-4777-8777-777777777773';
  phone constant text := '+6281234567890';
  whatsapp_sid uuid := gen_random_uuid();
  email_sid uuid := gen_random_uuid();
  admin_sid uuid := gen_random_uuid();
  session_expiry timestamptz := now() + interval '1 day';
  first_link constant text := repeat('a', 64);
  second_link constant text := repeat('b', 64);
  expired_link constant text := repeat('f', 64);
  third_link constant text := repeat('c', 64);
  fourth_link constant text := repeat('d', 64);
  fifth_link constant text := repeat('e', 64);
begin
  if to_regprocedure('public.portal_issue_whatsapp_link(uuid,uuid,text)') is null then
    raise exception 'WhatsApp link issuance is unavailable';
  end if;

  if has_function_privilege('anon', 'public.portal_issue_whatsapp_link(uuid,uuid,text)', 'EXECUTE')
    or has_function_privilege('authenticated', 'public.portal_issue_whatsapp_link(uuid,uuid,text)', 'EXECUTE')
    or has_function_privilege('anon', 'public.portal_redeem_whatsapp_link(text,text,uuid,timestamptz)', 'EXECUTE')
    or has_function_privilege('authenticated', 'public.portal_redeem_whatsapp_link(text,text,uuid,timestamptz)', 'EXECUTE')
    or not has_function_privilege('service_role', 'public.portal_issue_whatsapp_link(uuid,uuid,text)', 'EXECUTE')
    or not has_function_privilege('service_role', 'public.portal_redeem_whatsapp_link(text,text,uuid,timestamptz)', 'EXECUTE')
  then raise exception 'link RPCs must be callable only by the service role among API roles'; end if;

  if public.portal_issue_whatsapp_link(member_id, email_user, first_link) is not null
    or public.portal_issue_whatsapp_link('77777777-7777-4777-8777-777777777774', admin_id, first_link) is not null
    or public.portal_issue_whatsapp_link('77777777-7777-4777-8777-777777777775', admin_id, first_link) is not null
    or public.portal_issue_whatsapp_link(member_id, admin_id, 'invalid') is not null
  then raise exception 'issuance must reject non-admins, invalid phones, pending members and malformed digests'; end if;

  perform public.portal_issue_whatsapp_link(member_id, admin_id, expired_link);
  if not exists (
    select 1 from public.portal_whatsapp_links l where l.digest = expired_link
      and l.expires_at between statement_timestamp() + interval '15 minutes'
                           and clock_timestamp() + interval '15 minutes'
  ) then raise exception 'issued links must have a 15-minute lifetime'; end if;
  update public.portal_whatsapp_links set expires_at = clock_timestamp() - interval '1 second'
    where digest = expired_link;
  if public.portal_redeem_whatsapp_link(expired_link, phone, whatsapp_sid, session_expiry) is not null then
    raise exception 'expired links must not create sessions';
  end if;

  if public.portal_issue_whatsapp_link(member_id, admin_id, first_link) is distinct from phone then
    raise exception 'issuance must return the canonical stored phone';
  end if;
  if public.portal_issue_whatsapp_link(member_id, admin_id, second_link) is distinct from phone then
    raise exception 'replacement issuance must succeed';
  end if;
  if public.portal_redeem_whatsapp_link(first_link, phone, whatsapp_sid, session_expiry) is not null
    or public.portal_redeem_whatsapp_link(second_link, '+6281234567899', whatsapp_sid, session_expiry) is not null
    or public.portal_redeem_whatsapp_link(second_link, null, whatsapp_sid, session_expiry) is not null
    or public.portal_redeem_whatsapp_link(second_link, phone, whatsapp_sid, now() - interval '1 second') is not null
  then raise exception 'redemption must reject replaced links, wrong or null phones, and expired sessions'; end if;

  if public.portal_redeem_whatsapp_link(second_link, phone, whatsapp_sid, session_expiry) is distinct from member_id then
    raise exception 'valid redemption must create a session for the approved member';
  end if;
  if public.portal_redeem_whatsapp_link(second_link, phone, gen_random_uuid(), session_expiry) is not null then
    raise exception 'redemption must be single-use';
  end if;
  if not public.portal_session_is_active(whatsapp_sid, member_id, 'member') then
    raise exception 'WhatsApp session must be active without a Supabase Auth user';
  end if;
  if not exists (select 1 from public.portal_audit_log where actor = admin_id::text and target = member_id::text)
    or exists (select 1 from public.portal_audit_log a where a.target = member_id::text
      and (to_jsonb(a)::text like '%' || first_link || '%' or to_jsonb(a)::text like '%' || second_link || '%'))
  then raise exception 'issuance must be audited without exposing the digest'; end if;

  begin
    insert into public.portal_sessions (id, subject, role, expires_at, whatsapp_normalized)
      values (gen_random_uuid(), admin_id, 'admin', session_expiry, phone);
    raise exception 'database accepted an admin session without an Auth user';
  exception when check_violation then null;
  end;
  begin
    insert into public.portal_sessions (id, subject, role, expires_at)
      values (gen_random_uuid(), member_id, 'member', session_expiry);
    raise exception 'database accepted a member session without an identity';
  exception when check_violation then null;
  end;

  insert into public.portal_sessions (id, auth_user_id, subject, role, expires_at) values
    (email_sid, email_user, member_id, 'member', session_expiry),
    (admin_sid, admin_id, admin_id, 'admin', session_expiry);
  if not public.portal_session_is_active(email_sid, member_id, 'member')
    or not public.portal_session_is_active(admin_sid, admin_id, 'admin')
  then raise exception 'confirmed email member and verified admin sessions must stay valid'; end if;
  update auth.users set banned_until = now() + interval '1 day' where id = admin_id;
  if public.portal_session_is_active(admin_sid, admin_id, 'admin')
    or public.portal_issue_whatsapp_link(member_id, admin_id, third_link) is not null
  then raise exception 'banned admins must not use sessions or issue WhatsApp links'; end if;
  update auth.users set banned_until = null where id = admin_id;

  perform public.portal_issue_whatsapp_link(member_id, admin_id, third_link);
  update public.pendaftar set whatsapp = 'nomor tidak tersedia' where id = member_id;
  if public.portal_session_is_active(whatsapp_sid, member_id, 'member')
    or not public.portal_session_is_active(email_sid, member_id, 'member')
  then raise exception 'phone changes must revoke WhatsApp sessions without revoking email sessions'; end if;
  update public.pendaftar set whatsapp = phone where id = member_id;
  if public.portal_session_is_active(whatsapp_sid, member_id, 'member')
    or public.portal_redeem_whatsapp_link(third_link, phone, whatsapp_sid, session_expiry) is not null
  then raise exception 'restoring the phone must not revive WhatsApp sessions or links'; end if;

  perform public.portal_issue_whatsapp_link(member_id, admin_id, fourth_link);
  begin
    perform public.portal_redeem_whatsapp_link(fourth_link, phone, admin_sid, session_expiry);
    raise exception 'redemption overwrote an existing session';
  exception when unique_violation then null;
  end;
  if public.portal_redeem_whatsapp_link(fourth_link, phone, whatsapp_sid, session_expiry) is distinct from member_id then
    raise exception 'a failed session insert must not consume the link';
  end if;
  update public.pendaftar set email = null where id = member_id;
  update public.pendaftar set email = 'whatsapp-test-member@example.test' where id = member_id;
  if public.portal_session_is_active(email_sid, member_id, 'member')
    or not public.portal_session_is_active(whatsapp_sid, member_id, 'member')
  then raise exception 'email changes must permanently revoke only email member sessions'; end if;

  perform public.portal_issue_whatsapp_link(member_id, admin_id, fifth_link);
  update public.pendaftar set status = 'ditolak' where id = member_id;
  update public.pendaftar set status = 'disetujui' where id = member_id;
  if public.portal_session_is_active(whatsapp_sid, member_id, 'member')
    or public.portal_redeem_whatsapp_link(fifth_link, phone, whatsapp_sid, session_expiry) is not null
    or not public.portal_session_is_active(admin_sid, admin_id, 'admin')
  then raise exception 'status changes must permanently revoke member sessions and links, not admins'; end if;
end;
$$;

rollback;
