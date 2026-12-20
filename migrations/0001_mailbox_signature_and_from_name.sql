ALTER TABLE `mailboxes` ADD `signature` text;--> statement-breakpoint
ALTER TABLE `mailboxes` ADD `from_name_mode` text DEFAULT 'mailbox' NOT NULL;