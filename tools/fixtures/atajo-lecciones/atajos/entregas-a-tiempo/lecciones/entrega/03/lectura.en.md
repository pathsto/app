---
original: d5d02b9abff5
---
# A written rule

A delivery is late if it leaves more than 10 minutes after its time. The rule is in [contar.py](../../../proyecto/contar.py), with Spanish names: `tarde` is late, `salida` the actual time and `prevista` the planned one.

```python
tarde = int(salida) - int(prevista) > 10
```
