#!/usr/bin/env node
"use strict";
const path = require("node:path"), contract = require("../config/route-authorization-contract");
const {collectInventory, auditInventory} = require("./route-authorization-inventory");
const routes = collectInventory(path.join(__dirname,".."));
const result = auditInventory(routes, contract);
if (Object.values(result).some(items => items.length)) {
  console.error(JSON.stringify(result,null,2));
  process.exitCode = 1;
} else console.log(`Route authorization contract matches ${routes.length} inventoried source routes (bounded coverage).`);
