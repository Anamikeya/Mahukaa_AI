CREATE TABLE `ledger` (
	`id` int AUTO_INCREMENT NOT NULL,
	`brand_id` int NOT NULL,
	`kind` varchar(8) NOT NULL,
	`amount` int NOT NULL,
	`note` varchar(200) NOT NULL,
	`ref` varchar(60),
	`created_at` datetime NOT NULL,
	CONSTRAINT `ledger_id` PRIMARY KEY(`id`),
	CONSTRAINT `ledger_ref` UNIQUE(`ref`)
);
--> statement-breakpoint
ALTER TABLE `brands` ADD `wallet` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `brands` ADD `bonus_tryons` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `clicks` ADD `fee` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `clicks` ADD `visitor` varchar(16);--> statement-breakpoint
ALTER TABLE `garments` ADD `featured_until` datetime;--> statement-breakpoint
CREATE INDEX `ledger_brand` ON `ledger` (`brand_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `clicks_visitor` ON `clicks` (`garment_id`,`visitor`,`created_at`);