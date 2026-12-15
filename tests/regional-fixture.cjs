const fs=require('node:fs');const path=require('node:path');
class BinaryFile {
 constructor(...parts){this.path=path.join(...parts);const name=parts.at(-1);if(name==='copernicus-n11e076-v1.dem')this.path=path.resolve('assets/terrain/n11e076-elevation.dem');if(name==='worldcover-n11e076-v1.cover')this.path=path.resolve('assets/terrain/n11e076-classes.cover');}
 get exists(){return fs.existsSync(this.path);}get size(){return fs.statSync(this.path).size;}
 open(){const fd=fs.openSync(this.path,'r');return {offset:0,async readBytes(length){const bytes=Buffer.alloc(length);const count=fs.readSync(fd,bytes,0,length,this.offset);this.offset+=count;return bytes.subarray(0,count);},close(){fs.closeSync(fd);}};}
}
exports.regionalMocks={'expo-asset':{Asset:{}},'expo-file-system':{File:BinaryFile,FileMode:{ReadOnly:1},Paths:{document:'/tmp'}},'../../../assets/terrain/n11e076-elevation.dem':1,'../../../assets/terrain/n11e076-classes.cover':2};
