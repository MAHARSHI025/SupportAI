-- Only verified accounts exist in users. A matching address can see a pending invitation.
CREATE POLICY invitation_recipient ON business_invitations FOR SELECT USING (
  expires_at > now() AND email=(SELECT email FROM users WHERE id::text=current_setting('app.user_id',true))
);
CREATE INDEX invitations_inbox ON business_invitations(email, expires_at);
CREATE POLICY invited_workspace ON businesses FOR SELECT USING (
  EXISTS (SELECT 1 FROM business_invitations i JOIN users u ON u.email=i.email
   WHERE i.business_id=businesses.id AND i.expires_at>now() AND u.id::text=current_setting('app.user_id',true))
);
