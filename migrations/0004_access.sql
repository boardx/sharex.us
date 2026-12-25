-- Invalidate delegated keys if the workspace owner credential is rotated or disabled.
CREATE TRIGGER revoke_agent_keys AFTER UPDATE OF token_hash ON workspaces
WHEN NEW.token_hash <> OLD.token_hash BEGIN
  DELETE FROM agent_keys WHERE workspace=NEW.id;
END;
-- Only for measuring ShareX's own pilot signup sources, separate from verified customer conversions.
ALTER TABLE leads ADD COLUMN source_post TEXT;
