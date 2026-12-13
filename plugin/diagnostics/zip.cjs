// SPDX-License-Identifier: GPL-3.0-or-later
const {crc32} = require('node:zlib');
function zipReport(entryName,bytes) {
 // Single UTF-8 JSON entry (ZIP store), independent of PowerShell and shell quoting.
 const name = Buffer.from(entryName);
 const local = Buffer.alloc(30), central = Buffer.alloc(46), end = Buffer.alloc(22);
 local.writeUInt32LE(0x04034b50,0); local.writeUInt16LE(20,4);
 central.writeUInt32LE(0x02014b50,0); central.writeUInt16LE(20,4); central.writeUInt16LE(20,6);
 const checksum = crc32(bytes);
 const date = ((new Date().getUTCFullYear()-1980)<<9) | ((new Date().getUTCMonth()+1)<<5) | new Date().getUTCDate();
 for (const [header,offset] of [[local,12],[central,14]]) {
  header.writeUInt16LE(date,offset);
  header.writeUInt32LE(checksum,offset+2);
  header.writeUInt32LE(bytes.length,offset+6);
  header.writeUInt32LE(bytes.length,offset+10);
  header.writeUInt16LE(name.length,offset+14);
 }
 end.writeUInt32LE(0x06054b50,0); end.writeUInt16LE(1,8); end.writeUInt16LE(1,10);
 end.writeUInt32LE(central.length+name.length,12); end.writeUInt32LE(local.length+name.length+bytes.length,16);
 return Buffer.concat([local,name,bytes,central,name,end]);
}

module.exports = {zipReport};
