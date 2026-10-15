// src/commands/show/arp.js — "show arp" / "show ip arp": the device's ARP table (IOS-BEHAVIOR §14.10). [P2-08]
CT.define('commands/show/arp', ['util/text'], function (text) {
  'use strict';

  function render(ctx) {
    var lines = ['Protocol  Address          Age (min)  Hardware Addr   Type   Interface'];
    ctx.lab.arpTable().forEach(function (r) {
      lines.push(text.padRight('Internet', 10) + text.padRight(r.ip, 24) + text.padRight(r.age, 4) +
        text.padRight(r.mac, 16) + text.padRight('ARPA', 7) + r.ifName);
    });
    ctx.out.lines(lines);
  }

  return [
    { id: 'show.arp', modes: ['user-exec', 'priv-exec'], syntax: 'show arp', pipe: true, help: { arp: 'ARP table' }, run: render },
    {
      id: 'show.ip.arp', modes: ['user-exec', 'priv-exec'], syntax: 'show ip arp', pipe: true,
      help: { ip: 'IP information', arp: 'IP ARP table' }, run: render
    }
  ];
});
