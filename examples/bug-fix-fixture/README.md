# Afus Bug-fix Fixture Example

This example documents the bug-fix scenario used by the Afus acceptance suite.

Fixture shape:

```js
// math.js
export function add(a, b) {
  return a - b;
}
```

```js
// math.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { add } from './math.js';

test('add', () => assert.equal(add(2, 3), 5));
```

Afus should edit `math.js`, run `node --test math.test.mjs`, and return a final answer.

Run:

```bash
afus acceptance suite
```
