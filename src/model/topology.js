// src/model/topology.js — link graph operations on a lab: add/remove links, find peers and free ports. [P2-02]
CT.define('model/topology', ['model/config'], function (modelConfig) {
  'use strict';

  function physicalPorts(device) {
    return modelConfig.listInterfaceNames(device.profile).filter(function (name) {
      var def = modelConfig.typeDefForName(name, device.profile);
      return def && !def.virtual;
    });
  }

  function linkAt(lab, deviceId, port) {
    for (var i = 0; i < lab.links.length; i++) {
      var l = lab.links[i];
      if ((l.a.device === deviceId && l.a.port === port) || (l.b.device === deviceId && l.b.port === port)) return l;
    }
    return null;
  }

  // The far end of whatever is plugged into deviceId/port, or null.
  function peerOf(lab, deviceId, port) {
    var l = linkAt(lab, deviceId, port);
    if (!l) return null;
    return l.a.device === deviceId && l.a.port === port ? { device: l.b.device, port: l.b.port } : { device: l.a.device, port: l.a.port };
  }

  function freePorts(lab, deviceId) {
    var device = lab.devices[deviceId];
    if (!device) return [];
    return physicalPorts(device).filter(function (port) { return !linkAt(lab, deviceId, port); });
  }

  function endpointError(lab, end) {
    var device = lab.devices[end.device];
    if (!device) return 'Unknown device "' + end.device + '".';
    if (physicalPorts(device).indexOf(end.port) === -1) return device.id + ' has no port "' + end.port + '".';
    if (linkAt(lab, end.device, end.port)) return end.device + ' ' + end.port + ' is already connected.';
    return null;
  }

  // a, b: { device, port }. -> { ok:true, link } | { ok:false, error }. A successful add bumps lab.version.
  function addLink(lab, a, b, cable) {
    if (a.device === b.device) return { ok: false, error: 'A device cannot be linked to itself.' };
    var error = endpointError(lab, a) || endpointError(lab, b);
    if (error) return { ok: false, error: error };
    var link = {
      id: 'link-' + lab.nextIds.link,
      a: { device: a.device, port: a.port },
      b: { device: b.device, port: b.port },
      cable: cable || 'copper-straight'
    };
    lab.nextIds.link++;
    lab.links.push(link);
    lab.version++;
    return { ok: true, link: link };
  }

  function removeLink(lab, linkId) {
    var before = lab.links.length;
    lab.links = lab.links.filter(function (l) { return l.id !== linkId; });
    if (lab.links.length === before) return false;
    lab.version++;
    return true;
  }

  return { addLink: addLink, removeLink: removeLink, peerOf: peerOf, linkAt: linkAt, freePorts: freePorts };
});
