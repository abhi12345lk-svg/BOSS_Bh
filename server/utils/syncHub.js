const { EventEmitter } = require('node:events');

const syncEmitter = new EventEmitter();
syncEmitter.setMaxListeners(200);

let revision = Date.now();

const publishSyncEvent = (meta = {}) => {
  revision += 1;
  syncEmitter.emit('sync', {
    v: revision,
    ts: Date.now(),
    ...meta,
  });
};

const getSyncRevision = () => revision;

module.exports = {
  syncEmitter,
  publishSyncEvent,
  getSyncRevision,
};
