/* Runs the AI off the main thread so the board stays responsive while it thinks. */
importScripts('maps.js', 'engine.js', 'ai.js');
self.onmessage = function (e) {
  var m = e.data;
  self.postMessage({ id: m.id, action: AI.choose(Engine.hydrate(m.state), m.opts) });
};
