# Upload retry

The worker must retry an upload three times before failing.
One minute separates two attempts.
The worker must reject a checksum that does not match the manifest.
The failure line names the attempt count they recorded.
Reject the upload when the checksum does not match.
