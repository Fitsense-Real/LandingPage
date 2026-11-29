(function () {
  'use strict';

  var CLOUDFLARE_TOKEN = '';

  if (!CLOUDFLARE_TOKEN) return;
  var beacon = document.createElement('script');
  beacon.defer = true;
  beacon.src = 'https://static.cloudflareinsights.com/beacon.min.js';
  beacon.setAttribute('data-cf-beacon', JSON.stringify({ token: CLOUDFLARE_TOKEN }));
  document.head.appendChild(beacon);
})();
