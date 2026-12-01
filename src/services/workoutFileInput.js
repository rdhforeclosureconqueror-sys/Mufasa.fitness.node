"use strict";
const { ApiError } = require("../lib/apiResponse");
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const TYPES = { "image/png": /\.png$/i, "image/jpeg": /\.jpe?g$/i, "image/webp": /\.webp$/i, "application/pdf": /\.pdf$/i };
function validateFileInput(input) {
  const invalid = () => { throw new ApiError("VALIDATION_ERROR", "Choose one PNG, JPEG, WebP or PDF up to 5 MB. The file type and contents must match.", 400); };
  const { filename, mimeType, data } = input || {};
  if (typeof filename !== "string" || filename.length > 180 || /[\x00-\x1f/\\]/.test(filename) || !Object.hasOwn(TYPES, mimeType || "") || !TYPES[mimeType].test(filename) || typeof data !== "string" || !data.length || data.length > Math.ceil(MAX_FILE_BYTES / 3) * 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(data)) return invalid();
  const bytes = Buffer.from(data, "base64");
  if (!bytes.length || bytes.length > MAX_FILE_BYTES || bytes.toString("base64") !== data) return invalid();
  const matches = mimeType === "image/png" ? bytes.length >= 24 && bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) && bytes.toString("ascii",12,16) === "IHDR"
    : mimeType === "image/jpeg" ? bytes.length >= 4 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
    : mimeType === "image/webp" ? bytes.length >= 16 && bytes.toString("ascii",0,4) === "RIFF" && bytes.toString("ascii",8,12) === "WEBP"
    : /^%PDF-1\.[0-9]|^%PDF-2\.0/.test(bytes.toString("ascii",0,8)) && /%%EOF\s*$/.test(bytes.subarray(-1024).toString("ascii"));
  if (!matches) return invalid();
  // Signature validation is not a full decoder. Malformed/locked documents fail at the provider; never rendered server-side.
  return { filename, mimeType, data };
}
module.exports = { validateFileInput, MAX_FILE_BYTES };
