-- Nothing to undo: the schema is unchanged, and the removed signatures are
-- deliberately not recoverable. Putting them back would re-open identity
-- documents to anyone holding an old link, which is what this migration
-- closed. Rolling back the app code does not need them either: admins view
-- documents through links minted from the public ID columns.
SELECT 1;
