(function () {
  'use strict';

  var CLOUDFLARE_TOKEN = '4aeace5109354eaea742315e1f9a076a';

  if (!CLOUDFLARE_TOKEN) return;
  var beacon = document.createElement('script');
  beacon.defer = true;
  beacon.src = 'https://static.cloudflareinsights.com/beacon.min.js';
  beacon.setAttribute('data-cf-beacon', JSON.stringify({ token: CLOUDFLARE_TOKEN }));
  document.head.appendChild(beacon);
})();
