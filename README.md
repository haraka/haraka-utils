[![CI][ci-img]][ci-url]
[![Coverage Status][cov-img]][cov-url]
[![Maintainability][qlty-img]][qlty-url]

# @haraka/utils

General purpose [haraka](https://haraka.github.io) utilities.

## Usage

```js
import * as utils from '@haraka/utils'
// or
import { sanitize, TimerQueue } from '@haraka/utils'
```

The package is ESM and requires Node 24+. CommonJS code can still `require('@haraka/utils')`.

### FsyncWriteStream

An `fs.WriteStream` that fsyncs the file before closing it. `close()` flushes pending writes, fsyncs and closes, and returns a promise; it takes no callback.

```js
const ws = new FsyncWriteStream(tmp_path, { flags: 'wx' })
ws.write(data)
await ws.close()
```

### getVersion (dir)

Gets the version of the NPM package located at dir. If the dir is a git repo, it also appends the commit ID.

```js
utils.getVersion('.') // '1.1.2/45e3812'
```

### auth_results_value (str)

Formats str as an RFC 8601 Authentication-Results property value. Tokens and addr-specs are returned bare; anything else becomes a quoted-string.

```js
utils.auth_results_value('example.com') // 'example.com'
utils.auth_results_value('x; dkim=pass') // '"x; dkim=pass"'
```

## See Also

- [@haraka/net-utils](https://www.npmjs.com/package/@haraka/net-utils)

[ci-url]: https://github.com/haraka/haraka-utils/actions/workflows/ci.yml
[ci-img]: https://github.com/haraka/haraka-utils/actions/workflows/ci.yml/badge.svg
[cov-url]: https://codecov.io/github/haraka/haraka-utils?branch=master
[cov-img]: https://codecov.io/github/haraka/haraka-utils/coverage.svg
[qlty-img]: https://qlty.sh/gh/haraka/projects/haraka-utils/maintainability.svg
[qlty-url]: https://qlty.sh/gh/haraka/projects/haraka-utils
