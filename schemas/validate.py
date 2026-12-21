#!/usr/bin/env python3
"""Validate schemas/examples/*.example.json against the JSON Schemas (draft 2020-12).

Usage: python3 -I schemas/validate.py
Requires: pip install jsonschema referencing   (jsonschema >= 4.18)
Fallback for older jsonschema: RefResolver store.
"""
import json
import pathlib
import sys

from jsonschema import Draft202012Validator

ROOT = pathlib.Path(__file__).resolve().parent
schemas = {p.name: json.loads(p.read_text()) for p in ROOT.glob("*.schema.json")}

try:
    from referencing import Registry, Resource
    from referencing.jsonschema import DRAFT202012

    registry = Registry().with_resources(
        (s["$id"], Resource.from_contents(s, default_specification=DRAFT202012)) for s in schemas.values()
    )
    def validator(name):
        return Draft202012Validator(schemas[name], registry=registry)
except ImportError:  # older jsonschema
    from jsonschema import RefResolver
    store = {s["$id"]: s for s in schemas.values()}
    def validator(name):
        s = schemas[name]
        return Draft202012Validator(s, resolver=RefResolver(s["$id"], s, store=store))

for name, s in schemas.items():
    Draft202012Validator.check_schema(s)

KEYS = {"work": "work", "edition": "edition", "item": "item"}
LISTS = {"agents": "agent", "places": "place"}
errors = 0
for ex in sorted((ROOT / "examples").glob("*.example.json")):
    doc = json.loads(ex.read_text())
    jobs = [(k, doc[k], v) for k, v in KEYS.items() if k in doc]
    jobs += [(f"{k}[{i}]", o, v) for k, v in LISTS.items() for i, o in enumerate(doc.get(k, []))]
    for label, obj, kind in jobs:
        for e in sorted(validator(f"{kind}.schema.json").iter_errors(obj), key=lambda e: list(e.path)):
            errors += 1
            print(f"FAIL {ex.name} {label}: {'/'.join(map(str, e.path))}: {e.message}")
    # cross-reference checks the schema cannot express
    ids = {o["id"] for k in LISTS for o in doc.get(k, [])}
    for k in KEYS:
        if k in doc:
            ids.add(doc[k]["id"])
    text = json.dumps(doc)
    import re
    for ref in set(re.findall(r'"((?:agt|plc|wrk|edt|itm)_[0-9A-Z]{26})"', text)):
        if ref not in ids:
            errors += 1
            print(f"FAIL {ex.name}: dangling reference {ref}")
    print(f"checked {ex.name}")
sys.exit(1 if errors else 0)
