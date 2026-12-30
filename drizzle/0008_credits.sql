CREATE TABLE `payments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`ref` varchar(60) NOT NULL,
	`kind` varchar(8) NOT NULL,
	`user_id` int,
	`brand_id` int,
	`amount` int NOT NULL,
	`note` varchar(200) NOT NULL,
	`created_at` datetime NOT NULL,
	CONSTRAINT `payments_id` PRIMARY KEY(`id`),
	CONSTRAINT `payments_ref` UNIQUE(`ref`)
);
--> statement-breakpoint
ALTER TABLE `tryons` ADD `fund` varchar(6) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `tryons` ADD `drawing_at` datetime;--> statement-breakpoint
ALTER TABLE `users` ADD `credits` int DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX `payments_user` ON `payments` (`user_id`);--> statement-breakpoint
CREATE INDEX `payments_brand` ON `payments` (`brand_id`);