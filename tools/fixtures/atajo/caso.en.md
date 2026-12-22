---
original: fbef3c8ecfcb
---
# Worked example

Count visits with a red or large tag. One tag can have both properties.

```python
if color == "red" or size == "large":
    total += 1
```

| Color | Size | Add |
|---|---|---|
| red | large | 1 |
| blue | small | 0 |

The first row meets both conditions, but the counter advances only once.

[Try another list](hacer/reto.en.md)
