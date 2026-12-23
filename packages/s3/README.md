# @brawltome/s3

The S3 client: an object store on an S3 bucket, built on Bun's S3 client. The api keeps its replay files and the
public art in Cloudflare R2 through it.

It exposes `createS3ObjectStore(options)` and `S3ObjectStoreOptions` (endpoint, bucket and keys). The store fills the
`ObjectStore` port from `@brawltome/replays`, which is all it depends on. It reaches an object at
`<endpoint>/<bucket>/<key>` and signs every request with SigV4, in region `auto` unless `S3_REGION` or `AWS_REGION`
is set.

A read or write gets four seconds and is then sent once more, because R2 now and then leaves a single request without an
answer for minutes. A second failure is thrown. A delete waits for its answer.

The app builds the stores. Modules may not import this package: a module gets its store through its runtime.
