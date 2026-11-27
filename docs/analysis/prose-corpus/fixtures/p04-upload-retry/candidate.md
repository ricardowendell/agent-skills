# Upload retry

An upload is retried three times before it fails.
One minute separates two attempts.
A checksum that differs from the manifest is rejected.
The failure line carries the attempt count they recorded.
A 400 response is not retried.
A mismatched checksum rejects the upload.
