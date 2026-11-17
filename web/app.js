/* Stockwise browser frontend. All protected operations are checked by the FastAPI
   server; hiding frontend controls is an extra convenience, not authorization. */
'use strict';

// Icon paths are bundled so the interface also works without a CDN.
const paths = {
  box:'<path d="m3 7 9-4 9 4v10l-9 4-9-4V7Z"/><path d="m3 7 9 5 9-5M12 12v9"/>',
  dashboard:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  products:'<path d="m4 10 8-5 8 5v9l-8 4-8-4V10Z"/><path d="m4 10 8 4 8-4M12 14v9"/>',
  cart:'<circle cx="9" cy="20" r="1"/><circle cx="20" cy="20" r="1"/><path d="M2 3h2l3 13h14l2-10H5"/>',
  history:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 3"/>',
  users:'<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M8.5 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM17 4a4 4 0 0 1 0 8M23 21v-2a4 4 0 0 0-3-3.87"/>',
  alert:'<path d="m12 3 10 18H2L12 3Z"/><path d="M12 9v4M12 17h.01"/>',
  trend:'<path d="m3 17 6-6 4 4 8-8M15 7h6v6"/>',
  dollar:'<path d="M12 2v20M17 6a5 5 0 0 0-10 2c0 5 10 3 10 8a5 5 0 0 1-10 2"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="m16 16 5 5"/>',
  plus:'<path d="M12 4v16M4 12h16"/>',
  minus:'<path d="M4 12h16"/>',
  arrow:'<path d="M5 12h14M13 6l6 6-6 6"/>',
  chevron:'<path d="m9 18 6-6-6-6"/>',
  logout:'<path d="M10 17l5-5-5-5M15 12H3M12 3h6a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3h-6"/>',
  edit:'<path d="m12 5 7 7M3 21l5-1 12-12a3 3 0 0 0-4-4L4 16l-1 5Z"/>',
  trash:'<path d="M4 7h16M10 11v7M14 11v7M6 7l1 14h10l1-14M9 7V4h6v3"/>',
  check:'<path d="m4 12 5 5L20 6"/>',
  close:'<path d="M5 5l14 14M19 5 5 19"/>',
  sparkle:'<path d="m12 3 1.9 6.1L20 11l-6.1 1.9L12 19l-1.9-6.1L4 11l6.1-1.9L12 3ZM19 18l.6 1.4L21 20l-1.4.6L19 22l-.6-1.4L17 20l1.4-.6L19 18Z"/>',
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
  pin:'<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  filter:'<path d="M3 5h18l-7 8v6l-4 2v-8L3 5Z"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  shield:'<path d="M12 2 4 6v6c0 5 3.5 8.5 8 10 4.5-1.5 8-5 8-10V6l-8-4Z"/><path d="m9 12 2 2 4-4"/>',
  store:'<path d="M3 10h18v11H3V10ZM2 10l2-7h16l2 7M8 21v-7h7v7"/>',
  refresh:'<path d="M20 7v5h-5M4 17v-5h5"/><path d="M5 9a8 8 0 0 1 14-2l1 5M4 12l1 5a8 8 0 0 0 14-2"/>',
  camera:'<path d="M3 7h5l2-3h5l2 3h4v13H3V7Z"/><circle cx="12" cy="13" r="4"/>',
  book:'<path d="M4 4h7a4 4 0 0 1 4 4v13H8a4 4 0 0 0-4-4V4ZM20 4h-5a4 4 0 0 0-4 4"/>',
  bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4"/>'
};

/** Return a trusted, self-contained SVG icon. */
function icon(name, size='') { return `<svg class="icon ${size}" viewBox="0 0 24 24" aria-hidden="true">${paths[name]||paths.box}</svg>`; }
/** Escape text before inserting data from users or the API into HTML. */
function h(v) { return String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/** Present a monetary amount with two decimal places. */
function money(n) { return new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(n)||0); }
/** Present a date returned by the API. */
function shortDate(s) { const date=new Date(s); return isNaN(date) ? '—' : date.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}); }
/** Return the initials to display in profile avatars. */
function initials(s) { return String(s||'S').split(/\s+/).map(w=>w[0]||'').slice(0,2).join('').toUpperCase(); }
/** Show a transient, accessible success or error message. */
function toast(message,error=false) { const el=document.createElement('div'); el.className=`toast${error?' error':''}`; el.innerHTML=`${icon(error?'alert':'check','sm')}<span>${h(message)}</span>`; document.querySelector('#toast-root').append(el); setTimeout(()=>el.remove(),4800); }

const state = {token:sessionStorage.getItem('stockwise_token')||'',user:null,store:null,products:[],alerts:[],sales:[],report:null,team:[],cart:new Map(),view:'dashboard',search:'',category:'',lowOnly:false,checkoutSearch:'',authMode:'login',navOpen:false};
const privileged = () => state.user && ['owner','manager'].includes(state.user.role);
const isOwner = () => state.user && state.user.role==='owner';

/** Send a request to the existing FastAPI backend and translate API failures. */
async function api(path,{method='GET',body,auth=true}={}) {
  const headers={'Accept':'application/json'};
  if(body !== undefined) headers['Content-Type']='application/json';
  if(auth && state.token) headers['Authorization']=`Bearer ${state.token}`;
  const response=await fetch(path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store'});
  let data; try {data=await response.json();}catch {data=null;}
  if(!response.ok) {
    let detail=data?.detail||`Request failed (${response.status})`;
    if(Array.isArray(detail)) detail=detail.map(x=>`${x.loc?.slice(-1)[0]||'Field'}: ${x.msg}`).join('; ');
    if(response.status===401 && auth && path!=='/auth/me') { clearSession(); renderAuth(); }
    throw new Error(String(detail));
  }
  return data;
}
/** Forget the current login and clear pages containing protected data. */
function clearSession() { sessionStorage.removeItem('stockwise_token'); Object.assign(state,{token:'',user:null,store:null,products:[],alerts:[],sales:[],report:null,team:[],cart:new Map()}); }
/** Save session credentials only for this browser tab/session. */
function setSession(result) { state.token=result.access_token;state.user=result.user;sessionStorage.setItem('stockwise_token',result.access_token); }
/** Reload store-specific information; never request restricted reports as staff. */
async function refreshData() {
  const calls=[api('/store'),api('/products?limit=200'),api('/alerts/low-stock')];
  if(privileged()) calls.push(api('/sales?limit=100'),api('/reports/sales?days=30'));
  const results=await Promise.all(calls);
  [state.store,state.products,state.alerts]=results;
  if(privileged()) [state.sales,state.report]=results.slice(3); else { state.sales=[];state.report=null; }
  for(const [id] of state.cart) if(!state.products.some(p=>p.id===id)) state.cart.delete(id);
}
/** Restore a live token or show the login form on initial page load. */
async function boot() {
  if(!state.token){renderAuth();return;}
  try { state.user=await api('/auth/me');await refreshData();renderApp(); }
  catch(e) {clearSession();renderAuth();toast('Please sign in again.',true);}
}

/** Render the brand's sign-in form or store registration form. */
function renderAuth() {
  const register=state.authMode==='register';
  const localDemo=['localhost','127.0.0.1',''].includes(window.location.hostname);
  document.title=`${register?'Create a store':'Sign in'} · Stockwise`;
  document.querySelector('#app').innerHTML=`
  <div class="auth-shell">
    <section class="auth-art" aria-label="Stockwise overview">
      <div class="auth-brand"><span class="brand-mark">${icon('box','lg')}</span>Stockwise<span style="color:#b0dec9;font-size:9px;letter-spacing:1px;margin-left:4px;padding-top:3px">INVENTORY</span></div>
      <div class="auth-feature">
        <div class="auth-kicker">WORK SMARTER, SELL BETTER</div>
        <h1>Everything your store needs. <em>All in one place.</em></h1>
        <p>A simpler way to manage inventory, track your sales, and discover smarter product recommendations — made for small businesses.</p>
        <div class="mini-preview" aria-hidden="true"><div class="mini-preview-top"><b>Store overview</b><div class="mini-preview-dots"><span></span><span></span><span></span></div></div>
          <div class="mini-preview-row"><div class="mini-preview-tile"><span>Products</span><strong>128</strong></div><div class="mini-preview-tile"><span>Sales</span><strong>42</strong></div><div class="mini-preview-tile"><span>Revenue</span><strong>$3.2k</strong></div></div>
          <div class="mini-preview-bars"><span style="height:45%"></span><span style="height:64%"></span><span style="height:38%"></span><span style="height:75%"></span><span style="height:52%"></span><span style="height:94%"></span><span style="height:81%"></span></div>
        </div>
      </div>
      <div class="auth-foot">© ${new Date().getFullYear()} Stockwise · Capstone project prototype</div>
    </section>
    <main class="auth-right"><div class="auth-form-container">
      <span class="eyebrow">${register?'GET STARTED':'WELCOME BACK'}</span>
      <h1 class="auth-heading">${register?'Create your store':'Sign in to Stockwise'}</h1>
      <p class="auth-subheading">${register?'Set up your store and owner account to start managing inventory.':'Enter your account details to access your store workspace.'}</p>
      <form class="auth-fields" data-form="${register?'register':'login'}">
        ${register?`<div class="form-field"><label for="store_name">Store name</label><input class="input" id="store_name" name="store_name" placeholder="e.g. Vintage Corner" minlength="2" maxlength="120" required></div>
        <div class="form-field"><label for="owner_name">Your name</label><input class="input" id="owner_name" name="owner_name" placeholder="Your full name" required></div>`:''}
        <div class="form-field"><label for="email">Email address</label><input class="input" id="email" name="email" placeholder="you@yourstore.com" type="email" autocomplete="email" required></div>
        <div class="form-field"><label for="password">Password</label><input class="input" id="password" name="password" type="password" placeholder="${register?'At least 8 characters':'Enter your password'}" autocomplete="${register?'new-password':'current-password'}" minlength="${register?'8':'1'}" required></div>
        <button class="btn full large" type="submit">${register?'Create store and sign in':'Sign in'}${icon('arrow','sm')}</button>
      </form>
      <div class="auth-switch">${register?'Already have an account?':'New to Stockwise?'} <button class="link-button" data-action="auth-switch">${register?'Sign in':'Create a store'}</button></div>
      ${!register&&localDemo?`<div class="demo-area"><div class="demo-heading"><span>Try a local demo account</span><span>After running <code>python -m app.seed</code></span></div>
        <div class="demo-buttons"><button class="demo-button" data-action="demo" data-role="owner">${icon('shield','sm')} Owner</button><button class="demo-button" data-action="demo" data-role="manager">${icon('users','sm')} Manager</button><button class="demo-button" data-action="demo" data-role="staff">${icon('cart','sm')} Staff</button></div>
        <p class="field-help tiny" style="margin-top:11px">Demo accounts are only for local testing. Do not seed public deployments.</p></div>`:''}
    </div></main>
  </div>`;
}

/** Menu items shown according to the signed-in user's backend role. */
function navLinks() { return [{id:'dashboard',name:'Overview',icon:'dashboard'},{id:'inventory',name:'Inventory',icon:'products'},{id:'checkout',name:'Checkout',icon:'cart'},...(privileged()?[{id:'sales',name:'Sales & reports',icon:'history'}]:[]),...(isOwner()?[{id:'team',name:'Team access',icon:'users'}]:[])]; }
/** Build the persistent left sidebar, top bar, and selected work screen. */
function renderApp() {
  if(!state.user)return renderAuth();
  if(!navLinks().some(x=>x.id===state.view)) state.view='dashboard';
  const heading=navLinks().find(x=>x.id===state.view)?.name||'Overview';
  document.title=`${heading} · Stockwise`;
  document.querySelector('#app').innerHTML=`<div class="workspace ${state.navOpen?'nav-open':''}">
    <div class="sidebar-scrim" data-action="nav-close"></div>
    <aside class="sidebar">
      <div class="sidebar-brand"><span class="brand-mark">${icon('box')}</span>Stockwise</div>
      <div class="nav-section-label">WORKSPACE</div>
      <nav class="nav-list" aria-label="Main navigation">${navLinks().map(link=>`<button class="nav-item ${state.view===link.id?'active':''}" data-view="${link.id}" ${state.view===link.id?'aria-current="page"':''}>${icon(link.icon)}<span class="nav-label">${link.name}</span>${link.id==='inventory'&&state.alerts.length?`<span class="nav-indicator">${state.alerts.length}</span>`:''}</button>`).join('')}</nav>
      <div class="sidebar-lower">
        <div class="help-block"><strong>Keep things organized</strong><p>Inventory, sales, and recommendations in one simple workspace.</p><a href="/docs" target="_blank" rel="noopener">Open API documentation ↗</a></div>
        <div class="profile-side"><span class="avatar">${h(initials(state.user.full_name))}</span><div class="profile-text"><strong>${h(state.user.full_name)}</strong><small>${h(state.user.role)}</small></div><button class="icon-btn" title="Sign out" aria-label="Sign out" data-action="logout">${icon('logout','sm')}</button></div>
      </div>
    </aside>
    <div class="main"><header class="topbar"><div class="breadcrumb"><button class="icon-btn menu-button" data-action="nav-toggle" aria-label="Open menu">${icon('menu')}</button><span>Workspace</span><span class="chevron">/</span><strong>${h(heading)}</strong></div><div class="topbar-right"><span class="store-chip">${icon('store','sm')}${h(state.store?.name||'Your store')}</span><span class="top-role">${h(state.user.role)}</span></div></header>
      <main class="content" id="view-container">${viewMarkup()}</main>
    </div>
  </div>`;
}
/** Select the page template without exposing pages that require higher roles. */
function viewMarkup() {switch(state.view){case 'inventory':return inventoryView();case 'checkout':return checkoutView();case 'sales':return privileged()?salesView():dashboardView();case 'team':return isOwner()?teamView():dashboardView();default:return dashboardView();}}
/** Return one reusable summary metric card. */
function metric(label,value,foot,ico,variant='') {return `<div class="metric-card"><div class="metric-top"><span>${h(label)}</span><span class="metric-icon ${variant}">${icon(ico)}</span></div><div class="metric-value mono">${h(value)}</div><div class="metric-foot">${h(foot)}</div></div>`;}
/** Small category-specific icon for inventory rows. */
function productIcon(p) {const c=(p.category||'').toLowerCase();return `<span class="product-icon ${c==='cameras'?'cameras':c==='books'?'books':c==='accessories'?'accessories':''}">${icon(c==='cameras'?'camera':c==='books'?'book':'products','sm')}</span>`;}
/** Render the first page with summary cards, recent inventory and low-stock items. */
function dashboardView() {
  const units=state.products.reduce((s,p)=>s+p.quantity,0);
  const value=state.products.reduce((s,p)=>s+p.quantity*p.price,0);
  return `<div class="page-heading"><div><span class="eyebrow">YOUR WORKSPACE</span><h1>Good to see you, ${h(state.user.full_name.split(' ')[0])} 👋</h1><p>Here's what's happening at ${h(state.store?.name||'your store')} today.</p></div><div class="heading-actions">${privileged()?`<button class="btn" data-action="new-product">${icon('plus','sm')} Add product</button>`:`<button class="btn" data-view="checkout">${icon('cart','sm')} New checkout</button>`}</div></div>
    <section class="grid-cards" aria-label="Inventory summary">${metric('Total products',state.products.length,'Active product listings','products')}${metric('Items in stock',units,'Units across the store','box','blue')}${metric('Low stock alerts',state.alerts.length,'Products to keep an eye on','alert','amber')}${metric(privileged()?'Sales · last 30 days':'Inventory value',privileged()?money(state.report?.revenue||0):money(value),privileged()?`${state.report?.transaction_count||0} transactions`:'Current listed stock value','trend','purple')}</section>
    <div class="dashboard-panels"><section class="panel"><div class="panel-heading"><div><strong>Recently listed products</strong><p>A quick look at what's on your shelves</p></div><button class="text-link" data-view="inventory">View all ${icon('chevron','xs')}</button></div>${state.products.length?`<div class="table-wrap"><table class="simple-table"><thead><tr><th>Product</th><th>Price</th><th>Quantity</th><th>Status</th></tr></thead><tbody>${[...state.products].reverse().slice(0,5).map(p=>`<tr><td><div class="item-cell">${productIcon(p)}<div><span class="table-title">${h(p.name)}</span><span class="table-subtitle">${h(p.sku)}</span></div></div></td><td>${money(p.price)}</td><td>${p.quantity}</td><td>${stockTag(p)}</td></tr>`).join('')}</tbody></table></div>`:empty('No products yet','Add your first product to start tracking your inventory.','products')}</section>
      <section class="panel"><div class="panel-heading"><div><strong>Low stock watchlist</strong><p>Products that may need your attention</p></div><span class="tag warn">${state.alerts.length} alerts</span></div><div class="panel-body">${state.alerts.length?state.alerts.slice(0,6).map(p=>`<div class="low-item"><div><div class="low-name">${h(p.name)}</div><div class="low-note">${h(p.storage_location||p.category)}</div></div><span class="tag ${p.quantity===0?'danger':'warn'}">${p.quantity} left</span></div>`).join(''):empty('All stocked up','No products are currently below their threshold.','check')}</div></section></div>
    <section class="panel"><div class="panel-heading"><div><strong>Quick actions</strong><p>Jump right into your daily workflow</p></div></div><div class="panel-body" style="display:flex;flex-wrap:wrap;gap:10px"><button class="btn secondary" data-view="inventory">${icon('search','sm')} Browse inventory</button><button class="btn secondary" data-view="checkout">${icon('cart','sm')} Record a sale</button>${privileged()?`<button class="btn secondary" data-view="sales">${icon('trend','sm')} View sales reports</button>`:''}${isOwner()?`<button class="btn secondary" data-view="team">${icon('users','sm')} Manage employees</button>`:''}</div></section>`;
}
/** Color-coded stock status shown in inventory tables. */
function stockTag(p) {return p.quantity===0?'<span class="tag danger">Out of stock</span>':p.is_low_stock?'<span class="tag warn">Low stock</span>':'<span class="tag green">In stock</span>';}
/** Reusable empty state for tables and panels. */
function empty(title,description,ico='box') {return `<div class="empty"><div class="empty-icon">${icon(ico,'lg')}</div><strong>${h(title)}</strong><p>${h(description)}</p></div>`;}
/** Filter the already store-scoped inventory loaded from the backend. */
function filteredProducts() {const q=state.search.toLowerCase();return state.products.filter(p=>(!q||[p.name,p.sku,p.category,p.brand,p.storage_location].some(v=>String(v||'').toLowerCase().includes(q)))&&(!state.category||p.category===state.category)&&(!state.lowOnly||p.is_low_stock));}
/** Show the full inventory listing with sorting/filtering and role-aware actions. */
function inventoryView() {const cats=[...new Set(state.products.map(p=>p.category))].sort();return `<div class="page-heading"><div><span class="eyebrow">INVENTORY MANAGEMENT</span><h1>Product inventory</h1><p>Keep track of every item, stock level, price, and storage location.</p></div>${privileged()?`<button class="btn" data-action="new-product">${icon('plus','sm')} Add new product</button>`:''}</div>
  <section class="panel"><div class="toolbar"><div class="toolbar-left"><div class="searchbox">${icon('search','sm')}<input id="inventory-search" placeholder="Search by name, SKU, location..." value="${h(state.search)}" aria-label="Search inventory"></div>
    <select id="category-filter" class="filter-select" aria-label="Filter by category"><option value="">All categories</option>${cats.map(c=>`<option value="${h(c)}" ${state.category===c?'selected':''}>${h(c)}</option>`).join('')}</select><label class="checkbox-inline"><input id="low-filter" type="checkbox" ${state.lowOnly?'checked':''}> Low stock only</label></div><div class="smalltext muted" id="inventory-count">${filteredProducts().length} products</div></div>
    <div class="table-wrap" id="inventory-results">${inventoryRows()}</div></section>`;}
/** Render only the changing table section after users type into search. */
function inventoryRows() {const rows=filteredProducts();return rows.length?`<table class="simple-table"><thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>Location</th><th>Status</th>${privileged()?'<th>Action</th>':''}</tr></thead><tbody>${rows.map(p=>`<tr><td><div class="item-cell">${productIcon(p)}<div><span class="table-title">${h(p.name)}</span><span class="table-subtitle">${h(p.sku)}</span></div></div></td><td><span class="tag">${h(p.category)}</span></td><td><b class="mono" style="color:#35594c">${money(p.price)}</b></td><td class="mono">${p.quantity}</td><td>${h(p.storage_location||'—')}</td><td>${stockTag(p)}</td>${privileged()?`<td><button class="product-row-action" title="Edit product" aria-label="Edit ${h(p.name)}" data-action="edit-product" data-id="${p.id}">${icon('edit','sm')}</button></td>`:''}</tr>`).join('')}</tbody></table>`:empty('No matching products','Try a different search or clear your filters.','search');}
/** Draw a purchasable list and current cart for front-desk staff. */
function checkoutView() {return `<div class="page-heading"><div><span class="eyebrow">POINT OF SALE</span><h1>New checkout</h1><p>Select products, review suggestions, and complete a transaction.</p></div></div><div class="checkout-grid">
    <section class="panel"><div class="panel-heading"><div><strong>Available products</strong><p>Click an item to add it to the cart</p></div></div><div class="toolbar"><div class="searchbox" style="flex:1">${icon('search','sm')}<input id="checkout-search" aria-label="Search products for checkout" value="${h(state.checkoutSearch)}" placeholder="Find an item to sell..."></div></div><div class="checkout-list" id="pick-list">${checkoutList()}</div></section>
    <section class="panel"><div class="panel-heading"><div><strong>Current sale</strong><p>Products selected for this transaction</p></div><span class="tag green" id="cart-count">${cartCount()} items</span></div><div class="panel-body" id="cart-body">${cartBody()}</div></section>
  </div>`;}
/** Filter items for the checkout selection pane. */
function checkoutList() {const q=state.checkoutSearch.toLowerCase();const products=state.products.filter(p=>!q||[p.name,p.sku,p.category].some(s=>String(s).toLowerCase().includes(q)));return products.length?products.map(p=>`<button class="pick-item" data-action="cart-add" data-id="${p.id}" ${p.quantity===0?'disabled':''}>${productIcon(p)}<div><strong>${h(p.name)}</strong><small>${h(p.sku)} · ${p.quantity} in stock</small></div><div class="pick-price mono">${money(p.price)}</div>${icon('plus','sm')}</button>`).join(''):empty('No products found','Try a different search.','search');}
/** Return a count of units (not merely distinct products) in the cart. */
function cartCount() {return [...state.cart.values()].reduce((n,v)=>n+v,0);}
/** Show selected items, quantities, totals, and payment methods. */
function cartBody() {let total=0;const rows=[];for(const [id,q] of state.cart) {const p=state.products.find(p=>p.id===id);if(!p)continue;total+=p.price*q;rows.push(`<div class="cart-item"><div><strong>${h(p.name)}</strong><small>${money(p.price)} each</small></div><div class="cart-controls"><button class="qty-btn" data-action="cart-minus" data-id="${id}" aria-label="Remove one ${h(p.name)}">−</button><b class="mono">${q}</b><button class="qty-btn" data-action="cart-add" data-id="${id}" ${q>=p.quantity?'disabled':''} aria-label="Add one ${h(p.name)}">+</button></div></div>`);}
  if(!rows.length)return empty('Your cart is empty','Choose a product on the left to begin a sale.','cart');
  return `${rows.join('')}<div class="cart-totals"><span>Order total</span><strong class="mono">${money(total)}</strong></div><div class="form-field"><label for="payment-method">Payment method (record only)</label><select class="select" id="payment-method"><option value="cash">Cash</option><option value="card">Card (external payment)</option><option value="other">Other</option></select><span class="field-help tiny">This app records sales; it does not charge credit cards.</span></div><button class="btn full" style="margin-top:18px" data-action="checkout-complete">${icon('check','sm')} Complete sale</button><button class="btn ghost full small" style="margin-top:6px" data-action="cart-clear">Clear cart</button><div id="checkout-recs" style="margin-top:18px">${empty('Add-on ideas','Product recommendations appear here.','sparkle')}</div>`;}
/** Get and display server-calculated product recommendations for the cart. */
async function updateRecommendations() {const root=document.querySelector('#checkout-recs');if(!root||!state.cart.size)return;try {const recs=await api('/recommendations/checkout',{method:'POST',body:{product_ids:[...state.cart.keys()]}});if(!document.querySelector('#checkout-recs'))return;root.innerHTML=`<div style="font-size:12px;font-weight:800;margin:6px 0 5px">${icon('sparkle','sm')} Recommended add-ons</div>${recs.length?recs.slice(0,3).map(r=>`<div class="recommendation">${productIcon(r.product)}<div><strong>${h(r.product.name)}</strong><small>${h(r.reason)}</small></div><button class="btn secondary small" data-action="cart-add" data-id="${r.product.id}">${icon('plus','xs')} ${money(r.product.price)}</button></div>`).join(''):'<p class="muted smalltext">No available recommendations yet.</p>'}`;}catch(e) {root.innerHTML='<p class="muted smalltext">Recommendations are currently unavailable.</p>';}}
/** Draw a report view reserved for managers and owners. */
function salesView() {const report=state.report||{};const tops=report.top_products||[];const max=Math.max(1,...tops.map(p=>p.units_sold));return `<div class="page-heading"><div><span class="eyebrow">BUSINESS PERFORMANCE</span><h1>Sales & reports</h1><p>A quick view of your store's recent activity and popular products.</p></div><button class="btn secondary" data-action="refresh">${icon('refresh','sm')} Refresh</button></div>
    <section class="grid-cards" style="grid-template-columns:repeat(2,minmax(0,1fr))">${metric('Revenue (30 days)',money(report.revenue||0),'Revenue recorded in completed sales','dollar')}${metric('Transactions (30 days)',report.transaction_count||0,'Completed checkout transactions','cart','blue')}</section>
    <div class="report-grid"><section class="panel"><div class="panel-heading"><div><strong>Best-selling products</strong><p>Number of units sold in the last 30 days</p></div></div><div class="panel-body">${tops.length?tops.map(p=>`<div class="bar-item"><div class="bar-item-top"><strong>${h(p.name)}</strong><span class="muted mono">${p.units_sold} sold</span></div><div class="bar-outer"><div class="bar-fill" style="width:${Math.max(3,100*p.units_sold/max)}%"></div></div></div>`).join(''):empty('Not enough data','Record some sales to see your best performers.','trend')}</div></section>
      <section class="panel"><div class="panel-heading"><div><strong>Recent transactions</strong><p>Latest sales and payment records</p></div></div><div class="panel-body">${state.sales.length?state.sales.slice(0,6).map(s=>`<div class="low-item"><div><div class="low-name">Sale #${s.id} · ${s.items.length} product${s.items.length!==1?'s':''}</div><div class="low-note">${shortDate(s.created_at)} · ${h(s.payment_method)}</div></div><b style="color:var(--green)">${money(s.total)}</b></div>`).join(''):empty('No transactions','Completed sales will appear here.','history')}</div></section></div>
    <section class="panel" style="margin-top:20px"><div class="panel-heading"><div><strong>Sales history</strong><p>Latest ${state.sales.length} transactions</p></div></div>${state.sales.length?`<div class="table-wrap"><table class="simple-table"><thead><tr><th>Sale</th><th>Date</th><th>Items</th><th>Payment</th><th>Total</th></tr></thead><tbody>${state.sales.map(s=>`<tr><td><span class="table-title">#${s.id}</span></td><td>${shortDate(s.created_at)}</td><td>${h(s.items.map(i=>`${i.quantity}× ${i.product_name}`).join(', '))}</td><td><span class="tag">${h(s.payment_method)}</span></td><td><b>${money(s.total)}</b></td></tr>`).join('')}</tbody></table></div>`:empty('No sales yet','Complete a sale to start your history.','cart')}</section>`;}
/** Owner-only team management view; role enforcement also occurs on the server. */
function teamView() {return `<div class="page-heading"><div><span class="eyebrow">STORE ADMINISTRATION</span><h1>Team access</h1><p>Invite employees and control what each person can do at your store.</p></div><button class="btn" data-action="new-user">${icon('plus','sm')} Add team member</button></div>
    <div class="panel"><div class="panel-heading"><div><strong>People in your store</strong><p>Only the store owner can manage roles and accounts</p></div><span class="tag green">${state.team.length} accounts</span></div>${state.team.length?`<div class="table-wrap"><table class="simple-table"><thead><tr><th>Member</th><th>Email</th><th>Role</th><th>Status</th><th>Action</th></tr></thead><tbody>${state.team.map(u=>`<tr><td><div class="item-cell"><span class="avatar">${h(initials(u.full_name))}</span><div><span class="table-title">${h(u.full_name)}</span><span class="table-subtitle">${u.id===state.user.id?'You':'Team member'}</span></div></div></td><td>${h(u.email)}</td><td>${u.role==='owner'?'<span class="tag green">Owner</span>':`<select class="filter-select" data-role-select="${u.id}" aria-label="Role for ${h(u.full_name)}"><option value="manager" ${u.role==='manager'?'selected':''}>Manager</option><option value="staff" ${u.role==='staff'?'selected':''}>Staff</option></select>`}</td><td>${u.is_active?'<span class="tag green">Active</span>':'<span class="tag danger">Inactive</span>'}</td><td>${u.role==='owner'?'<span class="muted">Protected</span>':`<button class="btn secondary small" data-action="toggle-user" data-id="${u.id}">${u.is_active?'Deactivate':'Reactivate'}</button>`}</td></tr>`).join('')}</tbody></table></div>`:empty('No team members','Create an employee account to get started.','users')}</div>
    <div class="panel" style="margin-top:20px"><div class="panel-heading"><strong>Permission guide</strong></div><div class="panel-body" style="display:grid;gap:13px"><div><b>Owner</b><p class="muted smalltext">Full access, including team management and product editing.</p></div><div><b>Manager</b><p class="muted smalltext">Inventory, pricing, checkout, and sales reports; cannot manage users.</p></div><div><b>Staff</b><p class="muted smalltext">View inventory, see alerts, and record customer sales only.</p></div></div></div>`;}

/** Build and display a modal dialog with consistent header and footer. */
function openModal(title,subtitle,body,footer,{narrow=false}={}) {document.querySelector('#modal-root').innerHTML=`<div class="modal-screen" data-overlay="1"><section class="modal ${narrow?'narrow':''}" role="dialog" aria-modal="true" aria-label="${h(title)}"><div class="modal-head"><div><h2>${h(title)}</h2><p>${h(subtitle)}</p></div><button class="icon-btn" data-action="close-modal" aria-label="Close dialog">${icon('close')}</button></div>${body}${footer||''}</section></div>`;const field=document.querySelector('.modal input');if(field)field.focus();}
/** Close any visible modal without modifying data. */
function closeModal() {document.querySelector('#modal-root').innerHTML='';}
/** Show owner/manager form to add or edit a stock item. */
function productModal(id=null) {if(!privileged())return;const p=state.products.find(x=>x.id===id);if(id&&!p)return;const v=(name,def='')=>h(p?.[name]??def);const selectOpts=(items,value)=>items.map(x=>`<option value="${h(x)}" ${value===x?'selected':''}>${h(x.replace(/_/g,' '))}</option>`).join('');const body=`<form id="product-form" data-form="product" data-id="${id||''}"><div class="modal-body"><div class="field-grid">
    <div class="form-field span-2"><label for="p-name">Product name *</label><input class="input" name="name" id="p-name" value="${v('name')}" placeholder="e.g. Vintage Denim Jacket" minlength="1" maxlength="160" required></div>
    <div class="form-field"><label>SKU *</label><input class="input" name="sku" value="${v('sku')}" placeholder="JACKET-001" required maxlength="60"></div>
    <div class="form-field"><label>Category *</label><input class="input" name="category" value="${v('category')}" placeholder="Clothing" required maxlength="80"></div>
    <div class="form-field"><label>Brand</label><input class="input" name="brand" value="${v('brand')}" placeholder="Optional" maxlength="80"></div>
    <div class="form-field"><label>Condition</label><select class="select" name="condition">${selectOpts(['new','like_new','good','fair','poor'],p?.condition||'good')}</select></div>
    <div class="form-field span-2"><label>Tags (comma separated)</label><input class="input" name="tags" value="${h((p?.tags||[]).join(', '))}" placeholder="denim, retro, outerwear"></div>
    <div class="form-field"><label>Price ($) *</label><input class="input" name="price" type="number" min="0" max="1000000" step="0.01" value="${v('price','0.00')}" required></div>
    <div class="form-field"><label>Quantity *</label><input class="input" name="quantity" type="number" min="0" step="1" value="${v('quantity',0)}" required></div>
    <div class="form-field"><label>Storage location</label><input class="input" name="storage_location" value="${v('storage_location')}" placeholder="Rack A3"></div>
    <div class="form-field"><label>Low-stock threshold</label><input class="input" name="low_stock_threshold" type="number" min="0" step="1" value="${v('low_stock_threshold',3)}" required></div>
    <div class="span-2"><button type="button" class="btn secondary small" data-action="price-hint">${icon('sparkle','sm')} Suggest a price</button><div id="price-suggestion-result" aria-live="polite"></div></div>
    </div></div><div class="modal-foot">${p?`<button type="button" class="btn ghost" data-action="archive-product" data-id="${p.id}" style="color:var(--red);margin-right:auto">${icon('trash','sm')} Archive</button>`:''}<button type="button" class="btn secondary" data-action="close-modal">Cancel</button><button class="btn" type="submit">${p?'Save changes':'Add product'}</button></div></form>`;
    openModal(p?'Edit product':'Add a new product',p?'Update product information or check a suggested price.':'Fill in the details to add the product to your inventory.',body,'');}
/** Owner-only form for creating employee accounts. */
function userModal() {if(!isOwner())return;openModal('Add team member','Create a manager or staff login for your store.',`<form data-form="user"><div class="modal-body"><div class="field-grid"><div class="form-field span-2"><label>Full name</label><input class="input" name="full_name" placeholder="Employee name" required></div><div class="form-field span-2"><label>Email address</label><input class="input" type="email" name="email" placeholder="staff@yourstore.com" required></div><div class="form-field span-2"><label>Temporary password</label><input class="input" name="password" type="password" minlength="8" placeholder="At least 8 characters" required></div><div class="form-field span-2"><label>Access level</label><select class="select" name="role"><option value="staff">Staff — checkout and view only</option><option value="manager">Manager — inventory and reports</option></select></div></div></div><div class="modal-foot"><button type="button" class="btn secondary" data-action="close-modal">Cancel</button><button class="btn" type="submit">Create account</button></div></form>`,'',{narrow:true});}
/** Switch sections, fetching owner-only team data on demand. */
async function navigate(next) {if(!navLinks().some(x=>x.id===next))return;state.view=next;state.navOpen=false;if(next==='team') {try{state.team=await api('/users');}catch(e){toast(e.message,true);return;}}renderApp();if(next==='checkout'&&state.cart.size)updateRecommendations();window.scrollTo({top:0,behavior:'instant'});}
/** Update visible cart and related product suggestions after an edit. */
function rerenderCart(){if(state.view==='checkout'){const root=document.querySelector('#cart-body');if(root)root.innerHTML=cartBody();const count=document.querySelector('#cart-count');if(count)count.textContent=`${cartCount()} items`;if(state.cart.size)updateRecommendations();}}
/** Add a single unit to the cart but never exceed the current stock. */
function addToCart(id){const p=state.products.find(p=>p.id===id);if(!p)return;const next=(state.cart.get(id)||0)+1;if(next>p.quantity){toast('There is not enough stock for that item.',true);return;}state.cart.set(id,next);rerenderCart();}
/** Decrease a selected quantity; remove the item when it reaches zero. */
function subtractCart(id){const next=(state.cart.get(id)||0)-1;if(next<=0)state.cart.delete(id);else state.cart.set(id,next);rerenderCart();}
/** Serialize HTML form values into the schema required by the backend. */
function formObject(form){return Object.fromEntries(new FormData(form).entries());}
/** Save login or registration responses, then load the user's workspace. */
async function submitAuth(form,register){const f=formObject(form);const response=await api(register?'/auth/register-store':'/auth/login',{method:'POST',body:f,auth:false});setSession(response);state.view='dashboard';await refreshData();renderApp();toast(`Welcome to ${state.store.name}!`);}
/** Create or update a product, then refresh the store's summary figures. */
async function submitProduct(form){const f=formObject(form);const id=form.dataset.id;const body={...f,price:Number(f.price),quantity:Number(f.quantity),low_stock_threshold:Number(f.low_stock_threshold),tags:f.tags.split(',').map(x=>x.trim()).filter(Boolean)};await api(id?`/products/${id}`:'/products',{method:id?'PATCH':'POST',body});closeModal();await refreshData();renderApp();toast(id?'Product updated successfully.':'Product added to inventory.');}
/** Create a new manager/staff account and reload the owner-only team list. */
async function submitUser(form){await api('/users',{method:'POST',body:formObject(form)});state.team=await api('/users');closeModal();renderApp();toast('Team member created. Share their login privately.');}
/** Ask the backend for a price based on inventory with matching qualities. */
async function priceHint(){const form=document.querySelector('#product-form');if(!form)return;const f=formObject(form);if(!f.category.trim()){toast('Enter a category before requesting a price suggestion.',true);return;}const result=document.querySelector('#price-suggestion-result');result.innerHTML='<div class="loading" style="padding:12px"><span class="spinner"></span> Comparing similar products...</div>';try {const suggestion=await api('/products/price-suggestion',{method:'POST',body:{category:f.category,brand:f.brand,condition:f.condition,tags:f.tags.split(',').map(x=>x.trim()).filter(Boolean)}});result.innerHTML=suggestion.suggested_price===null?`<div class="result-box"><p>${h(suggestion.note||'Not enough similar products for a suggestion yet.')}</p></div>`:`<div class="result-box"><strong>${money(suggestion.range_low)} – ${money(suggestion.range_high)}</strong><p>Suggested price: <b>${money(suggestion.suggested_price)}</b>, based on ${suggestion.compared_count} similar items. You can still set your own price.</p><button type="button" class="btn small" style="margin-top:12px" data-action="use-price" data-price="${Number(suggestion.suggested_price).toFixed(2)}">Use suggested price</button></div>`;}catch(e){result.textContent=e.message;toast(e.message,true);}}
/** Validate and record a checkout, including inventory deduction. */
async function completeSale(){if(!state.cart.size){toast('Add at least one item.',true);return;}const method=document.querySelector('#payment-method')?.value||'cash';const sale=await api('/sales',{method:'POST',body:{items:[...state.cart.entries()].map(([product_id,quantity])=>({product_id,quantity})),payment_method:method}});state.cart.clear();await refreshData();renderApp();toast(`Sale #${sale.id} completed · ${money(sale.total)}`);}
/** Handle every action button without attaching separate listeners after each render. */
async function handleAction(btn) {const action=btn.dataset.action;const id=Number(btn.dataset.id||0);switch(action){
  case 'auth-switch':state.authMode=state.authMode==='login'?'register':'login';renderAuth();break;
  case 'demo':{const role=btn.dataset.role;const email=role==='owner'?'owner@vintage.demo':`${role}@vintage.demo`;const e=document.querySelector('#email'),p=document.querySelector('#password');if(e)e.value=email;if(p)p.value='DemoPass123!';break;}
  case 'logout':{try{await api('/auth/logout',{method:'POST'});}catch{}clearSession();state.authMode='login';renderAuth();toast('Signed out.');break;}
  case 'new-product':productModal();break;
  case 'edit-product':productModal(id);break;
  case 'new-user':userModal();break;
  case 'close-modal':closeModal();break;
  case 'nav-toggle':state.navOpen=!state.navOpen;renderApp();break;
  case 'nav-close':state.navOpen=false;renderApp();break;
  case 'cart-add':addToCart(id);break;
  case 'cart-minus':subtractCart(id);break;
  case 'cart-clear':state.cart.clear();rerenderCart();break;
  case 'checkout-complete':await completeSale();break;
  case 'price-hint':await priceHint();break;
  case 'use-price':{const input=document.querySelector('#product-form [name="price"]');if(input)input.value=btn.dataset.price;toast('Suggested price added to the form.');break;}
  case 'archive-product':if(privileged()&&window.confirm('Archive this product? Its sales history will be kept.')) {await api(`/products/${id}`,{method:'DELETE'});closeModal();await refreshData();renderApp();toast('Product archived.');}break;
  case 'toggle-user':{if(!isOwner())return;const u=state.team.find(u=>u.id===id);if(!u||u.role==='owner')return;await api(`/users/${id}`,{method:'PATCH',body:{is_active:!u.is_active}});state.team=await api('/users');renderApp();toast('Account status updated.');break;}
  case 'refresh':await refreshData();renderApp();toast('Data refreshed.');break;
}}

/** Route clicks to navigation or to the matching action handler. */
document.addEventListener('click',async e=>{if(e.target.dataset.overlay==='1'){closeModal();return;}const b=e.target.closest('[data-view],[data-action]');if(!b)return;e.preventDefault();if(b.disabled)return;try{b.disabled=true;if(b.dataset.view)await navigate(b.dataset.view);else await handleAction(b);}catch(err){toast(err.message||'Something went wrong.',true);}finally{if(b.isConnected)b.disabled=false;}});
/** Process HTML forms and show any backend validation error. */
document.addEventListener('submit',async e=>{const form=e.target.closest('form[data-form]');if(!form)return;e.preventDefault();const submit=form.querySelector('button[type="submit"]');try{if(submit)submit.disabled=true;switch(form.dataset.form){case 'login':await submitAuth(form,false);break;case 'register':await submitAuth(form,true);break;case 'product':await submitProduct(form);break;case 'user':await submitUser(form);break;}}catch(err){toast(err.message||'Something went wrong.',true);}finally{if(submit?.isConnected)submit.disabled=false;}});
/** Keep filtering responsive without repeatedly fetching from the server. */
document.addEventListener('input',e=>{if(e.target.id==='inventory-search'){state.search=e.target.value;const results=document.querySelector('#inventory-results');if(results)results.innerHTML=inventoryRows();const count=document.querySelector('#inventory-count');if(count)count.textContent=`${filteredProducts().length} products`;}if(e.target.id==='checkout-search'){state.checkoutSearch=e.target.value;const root=document.querySelector('#pick-list');if(root)root.innerHTML=checkoutList();}});
/** Apply filters or an owner's employee-role change. */
document.addEventListener('change',async e=>{if(e.target.id==='category-filter'||e.target.id==='low-filter'){state.category=document.querySelector('#category-filter')?.value||'';state.lowOnly=!!document.querySelector('#low-filter')?.checked;const results=document.querySelector('#inventory-results');if(results)results.innerHTML=inventoryRows();const count=document.querySelector('#inventory-count');if(count)count.textContent=`${filteredProducts().length} products`;}if(e.target.matches('[data-role-select]')){const id=Number(e.target.dataset.roleSelect);try{await api(`/users/${id}`,{method:'PATCH',body:{role:e.target.value}});state.team=await api('/users');renderApp();toast('Team member role updated.');}catch(err){toast(err.message,true);state.team=await api('/users');renderApp();}}});
/** Escape closes dialogs; no backdrop click can accidentally submit a form. */
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeModal();});

boot();
