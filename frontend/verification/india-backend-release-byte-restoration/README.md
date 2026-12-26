# Backend release byte restoration
The previous source tree contained a normalized final LF in the pinned canonical 001_schema_migrations.sql file. Restored the original final CRLF with UTF-8 BOM and unchanged SQL text, reproducing the independently recorded SHA-256 exactly:
813cb9186b5229fa085bb7d1bd3b4f0b4a044cf4395b17b48272929da84a06bb.
A path-specific Git attribute prevents checkout normalization. Source verification explicitly preserves this migration's raw bytes. The proposed synthetic database policy remains unadopted. No new migration, schema change, approval, release of clinical prescribing authority or SQL execution is authorized by this repair.
