DROP INDEX `clicks_visitor` ON `clicks`;--> statement-breakpoint
CREATE INDEX `clicks_seen` ON `clicks` (`brand_id`,`visitor`,`created_at`);