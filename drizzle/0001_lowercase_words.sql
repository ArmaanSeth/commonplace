-- Words are stored in lowercase; term_normalized already holds that form.
UPDATE "words" SET "term" = "term_normalized";
