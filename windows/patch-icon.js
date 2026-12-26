/* 给 win-unpacked 的主程序写入图标与版本信息（纯 JS，无需 wine） */
const fs = require('fs');
const path = require('path');
const { NtExecutable, NtExecutableResource, Resource, Data } = require('resedit');

const exePath = path.join(__dirname, '..', 'dist', 'win-unpacked', '小鱼陪你打游戏.exe');
const icoPath = path.join(__dirname, '..', 'dist', 'app.ico');

const exe = NtExecutable.from(fs.readFileSync(exePath), { ignoreCert: true });
const res = NtExecutableResource.from(exe);

const iconFile = Data.IconFile.from(fs.readFileSync(icoPath));
Resource.IconGroupEntry.replaceIconsForResource(
  res.entries, 1, 1033,
  iconFile.icons.map(i => i.data)
);

let vi = Resource.VersionInfo.fromEntries(res.entries)[0];
if (!vi) {
  vi = Resource.VersionInfo.createEmpty();
  vi.outputToResourceEntries(res.entries);
  vi = Resource.VersionInfo.fromEntries(res.entries)[0];
}
vi.setStringValues({ lang: 1033, codepage: 1200 }, {
  ProductName: '小鱼陪你打游戏',
  FileDescription: '小鱼陪你打游戏',
  CompanyName: '小鱼',
  LegalCopyright: '小鱼陪你打游戏',
  OriginalFilename: '小鱼陪你打游戏.exe',
  InternalName: 'xiaoyu-game-pet'
});
vi.setFileVersion(2, 4, 7, 0);
vi.setProductVersion(2, 4, 7, 0);
vi.outputToResourceEntries(res.entries);

res.outputResource(exe);
fs.writeFileSync(exePath, Buffer.from(exe.generate()));
console.log('icon + version patched:', exePath);
