// public/scripts/analytics.js
(() => {
  // Con "No rastrear" o Global Privacy Control no se registra ninguna visita.
  if (navigator.doNotTrack === "1" || window.doNotTrack === "1" || navigator.globalPrivacyControl === true) {
    window.__bdiTrack = () => {};
    return;
  }

  const SID_KEY = "bdi_sid";
  const getSid = () => {
    try {
      let sid = sessionStorage.getItem(SID_KEY);
      if (!sid) { sid = Math.random().toString(36).slice(2) + Date.now().toString(36); sessionStorage.setItem(SID_KEY, sid); }
      return sid;
    } catch { return "anon"; }
  };

  const send = (event, data) => {
    const payload = { event, sid: getSid(), path: location.pathname, referrer: document.referrer, ...data };
    if (navigator.sendBeacon) {
      navigator.sendBeacon("/api/track", JSON.stringify(payload));
    } else {
      fetch("/api/track", { method: "POST", body: JSON.stringify(payload), keepalive: true }).catch(() => {});
    }
  };

  // Page view
  send("page_view", { title: document.title });

  // Product view (pages matching /catalogo/SLUG/)
  const m = location.pathname.match(/^\/catalogo\/([^/]+)\/?$/);
  if (m && m[1] !== "categoria" && m[1] !== "marca" && m[1] !== "familia" && m[1] !== "nuevos") {
    const h1 = document.querySelector(".product__title, h1");
    send("product_view", { slug: m[1], title: h1?.textContent?.trim() || "" });
  }

  // Add to cart — hook into cart:updated after addItem
  const origAdd = window.Cart?.addItem;
  if (origAdd) {
    window.Cart.addItem = function(item) {
      origAdd.call(this, item);
      send("add_to_cart", { slug: item.slug, title: item.title, extra: { qty: item.qty || 1, price: item.price } });
    };
  }

  // Begin checkout
  if (location.pathname === "/checkout" || location.pathname === "/checkout/") {
    send("begin_checkout");
  }

  window.__bdiTrack = send;
})();
