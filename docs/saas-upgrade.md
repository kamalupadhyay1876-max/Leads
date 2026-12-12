# SaaS foundation upgrade

This is an additive foundation, not a public-launch declaration.

- Adds separate platform_admins identities, workspace lifecycle status, subscription records, manual UPI payment requests, billing settings, and platform audit events.
- Platform overview is available at GET /api/platform. Workspace suspension/reactivation is POST-protected via PATCH /api/platform and requires a platform_admins row with role super_admin.
- No workspace owner/admin/member role grants platform administration.
- Existing lead records and workspace identifiers are preserved.

After the owner's account exists and the email has been verified by the operator, bootstrap the platform administrator with:

```sql
insert into platform_admins (user_id, role)
select id, 'super_admin' from users where lower(email)=lower('YOUR_VERIFIED_ADMIN_EMAIL')
on conflict (user_id) do nothing;
```

Remaining launch gates: public business signup and email verification, workspace switching, invitation acceptance, workspace-scoped connector secrets, team permission enforcement, billing UI and manual payment review UI, provider integrations, mail delivery, backup/restore drills, and full integration/security tests.

UPI reference is not proof of payment. Verify the bank credit independently before activating a subscription. No automatic approval or recurring debit is implemented.
