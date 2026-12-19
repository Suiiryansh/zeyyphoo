#!/usr/bin/env node
'use strict';

const { getPaths } = require('./config');
const { detectSystem } = require('./system');

const paths = getPaths();
const info = detectSystem(paths);

console.log('\n╔══════════════════════════════════════════════╗');
console.log('║           ZEYYPHOO SYSTEM DOCTOR             ║');
console.log('╚══════════════════════════════════════════════╝\n');
console.log(`OS:         ${info.osName} (${info.kernel})`);
console.log(`Session:    ${info.desktop} / ${info.sessionType}`);
console.log(`CPU:        ${info.cpuModel} (${info.cpuThreads} threads)`);
console.log(`RAM:        ${info.freeMemGb} GB free / ${info.totalMemGb} GB total`);
console.log(`Disk:       ${info.disk.freeGb} GB free / ${info.disk.totalGb} GB total (${info.disk.usedPct}% used)`);
console.log(`GPUs:       ${info.gpu.gpus.join(' | ') || 'Unknown'}`);
console.log(`KVM:        ${info.kvm.writable ? 'READY (/dev/kvm rw)' : info.kvm.exists ? 'EXISTS (no rw access)' : 'NOT FOUND'}`);
console.log(`BinderFS:   ${info.binder.ready ? 'READY (kernel binder active)' : 'NOT DETECTED'}`);
console.log(`OVMF UEFI:  ${info.ovmfPath || 'Not found'}`);
console.log('\nAndroid Engines:');
for (const [k, eng] of Object.entries(info.engines)) {
  console.log(`  [${eng.ready ? 'OK' : '--'}] ${k.padEnd(10)} ${eng.label}`);
}
console.log('\nDetected Tools:');
for (const [name, bin] of Object.entries(info.tools)) {
  console.log(`  ${bin ? '✓' : '·'} ${name.padEnd(12)} ${bin || '(not installed)'}`);
}
console.log('\nRecommended QEMU VM Defaults:');
console.log(`  CPU: ${info.recommendedVmCores} cores | RAM: ${info.recommendedVmRamMb} MB | Disk: ${info.recommendedDiskGb} GB`);
if (info.recommendations.length > 0) {
  console.log('\nOptional Upgrades for Full Android Apps & Games:');
  for (const r of info.recommendations) {
    console.log(`  • ${r.title}`);
    console.log(`    $ ${r.command}`);
  }
}
console.log('\nShared folders:');
console.log(`  Shared:      ${paths.sharedDir}`);
console.log(`  APK Vault:   ${paths.apkDir}`);
console.log(`  Screenshots: ${paths.screenshotsDir}`);
console.log(`  VM Disks:    ${paths.vmDir}\n`);
