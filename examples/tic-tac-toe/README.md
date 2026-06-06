# Afus Tic Tac Toe Example

This example shows the target shape for Afus HTML-demo acceptance.

Run from an Afus repo:

```bash
afus acceptance html-demo --file index.html --repairs 1
```

The generated `index.html` should be self-contained and pass static plus lightweight browser validation:

- exactly 9 cells with `data-index="0"` through `data-index="8"`
- click handlers that alternate X/O
- win/draw status
- reset button

Afus can also run the broader suite:

```bash
afus acceptance suite
```
