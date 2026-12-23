-- Earlier migrations left some permissions to Supabase's defaults for new objects. Those defaults can differ from
-- project to project, so a new project could refuse these functions. From here on every permission is written down.
grant execute on function
  public.today_in_manila(),
  public.create_savings_goal(uuid, text, bigint, text, text, date, text, bigint),
  public.correct_goal_entry(uuid, uuid, text, bigint, date, text),
  public.transaction_totals(date, date, uuid, text),
  public.create_money_pocket(uuid, text, text, text, text, bigint, boolean, bigint),
  public.money_position(),
  public.invite_to_space(uuid, text, text),
  public.renew_space_invitation(uuid),
  public.cancel_space_invitation(uuid),
  public.respond_to_space_invitation(uuid, boolean),
  public.preview_space_invitation(text),
  public.set_space_member_role(uuid, uuid, text),
  public.end_space_membership(uuid, uuid),
  public.transfer_space_ownership(uuid, uuid),
  public.correct_shared_goal_entry(uuid, uuid, text, bigint, date, text)
to authenticated;

-- Identity columns count by themselves. Nobody needs the counter.
revoke all on all sequences in schema public from anon, authenticated;
