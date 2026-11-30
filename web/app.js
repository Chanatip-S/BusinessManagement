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
  upload:'<path d="M12 16V3M7 8l5-5 5 5M4 17v3h16v-3"/>',
  download:'<path d="M12 3v13m-5-5 5 5 5-5M4 18v3h16v-3"/>',
  bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4"/>',
  chart:'<path d="M3 3v18h18M7 15l4-4 3 2 5-7"/>'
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

const state = {token:sessionStorage.getItem('stockwise_token')||'',user:null,store:null,products:[],alerts:[],sales:[],report:null,team:[],cart:new Map(),view:'dashboard',search:'',category:'',lowOnly:false,checkoutSearch:'',authMode:'login',navOpen:false,history:[],imageUrls:new Map(),importFile:null,analytics:null,analyticsPeriod:'30d',analyticsMetric:'revenue',analyticsType:'line'};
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
/** Upload a file with the same authorization checks as JSON API calls. */
async function uploadApi(path, file) {
  const body = new FormData();
  body.append('file', file);
  const response = await fetch(path, {
    method:'POST', headers:{Authorization:`Bearer ${state.token}`},
    body, cache:'no-store'
  });
  let data; try { data = await response.json(); } catch { data = null; }
  if(!response.ok) {
    if(response.status===401){clearSession();renderAuth();}
    throw new Error(typeof data?.detail==='string'?data.detail:`Upload failed (${response.status})`);
  }
  return data;
}

/** Cache private product images only in memory, never in public image URLs. */
function clearImageCache(id=null) {
  for(const [key, url] of state.imageUrls) {
    if(id===null || key===id){URL.revokeObjectURL(url);state.imageUrls.delete(key);}
  }
}

/** Load product thumbnails using bearer tokens, keeping image data store-private. */
async function hydrateImages(){
  const nodes=[...document.querySelectorAll('img[data-product-image]')];
  const ids=[...new Set(nodes.map(n=>Number(n.dataset.productImage)))];
  await Promise.all(ids.map(async id=>{
    let url=state.imageUrls.get(id);
    if(!url){
      try {
        const res=await fetch(`/products/${id}/image`,{headers:{Authorization:`Bearer ${state.token}`},cache:'no-store'});
        if(!res.ok)return;
        const blob=await res.blob();
        url=URL.createObjectURL(blob);
        state.imageUrls.set(id,url);
      } catch {return;}
    }
    for(const img of document.querySelectorAll(`img[data-product-image="${id}"]`)){
      img.src=url;
      img.onload=()=>img.parentElement?.classList.add('is-loaded');
    }
  }));
}

/** Download a private CSV/XLSX export using the logged-in store session. */
async function downloadInventory(format){
  const res=await fetch(`/inventory/export?format=${format}`,{headers:{Authorization:`Bearer ${state.token}`},cache:'no-store'});
  if(!res.ok)throw new Error('Could not export inventory.');
  const url=URL.createObjectURL(await res.blob());
  const link=document.createElement('a');link.href=url;link.download=`stockwise-inventory.${format}`;
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),3000);
}

/** Forget the current login and clear pages containing protected data. */
function clearSession() { clearImageCache(); sessionStorage.removeItem('stockwise_token'); Object.assign(state,{token:'',user:null,store:null,products:[],alerts:[],sales:[],report:null,team:[],history:[],importFile:null,analytics:null,cart:new Map()}); }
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
function navLinks() { return [{id:'dashboard',name:'Overview',icon:'dashboard'},{id:'inventory',name:'Inventory',icon:'products'},{id:'checkout',name:'Checkout',icon:'cart'},...(privileged()?[{id:'sales',name:'Sales & reports',icon:'history'},{id:'analytics',name:'Analytics studio',icon:'chart'},{id:'history',name:'Inventory history',icon:'clock'}]:[]),...(isOwner()?[{id:'team',name:'Team access',icon:'users'}]:[])]; }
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
  hydrateImages();
}
/** Select the page template without exposing pages that require higher roles. */
function viewMarkup() {switch(state.view){case 'inventory':return inventoryView();case 'checkout':return checkoutView();case 'sales':return privileged()?salesView():dashboardView();case 'analytics':return privileged()?analyticsView():dashboardView();case 'history':return privileged()?historyView():dashboardView();case 'team':return isOwner()?teamView():dashboardView();default:return dashboardView();}}
/** Return one reusable summary metric card. */
function metric(label,value,foot,ico,variant='') {return `<div class="metric-card"><div class="metric-top"><span>${h(label)}</span><span class="metric-icon ${variant}">${icon(ico)}</span></div><div class="metric-value mono">${h(value)}</div><div class="metric-foot">${h(foot)}</div></div>`;}
/** Small category-specific icon for inventory rows. */
function productIcon(p) {const c=(p.category||'').toLowerCase();return `<span class="product-icon ${c==='cameras'?'cameras':c==='books'?'books':c==='accessories'?'accessories':''}">${icon(c==='cameras'?'camera':c==='books'?'book':'products','sm')}${p.has_image?`<img class="product-thumb" data-product-image="${p.id}" alt="" loading="lazy">`:''}</span>`;}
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
    <select id="category-filter" class="filter-select" aria-label="Filter by category"><option value="">All categories</option>${cats.map(c=>`<option value="${h(c)}" ${state.category===c?'selected':''}>${h(c)}</option>`).join('')}</select><label class="checkbox-inline"><input id="low-filter" type="checkbox" ${state.lowOnly?'checked':''}> Low stock only</label></div><div class="inventory-tools">${privileged()?`<button class="btn secondary small" data-action="import-products">${icon('upload','sm')} Import</button><button class="btn secondary small" data-action="export-csv">${icon('download','sm')} CSV</button><button class="btn secondary small" data-action="export-xlsx">${icon('download','sm')} Excel</button>`:''}<span class="smalltext muted" id="inventory-count">${filteredProducts().length} products</span></div></div>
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

/* V3: Visual analytics generator uses inline SVG, so charts work without a CDN. */
const chartPalette=['#368d76','#6d9fce','#dfad68','#9879c1','#d77f7b','#a6ba6f','#4f8291','#c59cbb'];
const chartLabels={revenue:'Revenue ($)',transactions:'Transactions',units:'Units sold',categories:'Inventory categories',top:'Best-selling products'};

/** Fetch all chart datasets for this store, using the server's role checks. */
async function fetchAnalytics(){
  if(!privileged())throw new Error('Analytics is restricted to managers and owners.');
  state.analytics=await api(`/analytics/dashboard?period=${encodeURIComponent(state.analyticsPeriod)}`);
}

/** Produce one accessible SVG line/bar chart from business data. */
function timeseriesSvg(points,metric,type){
  if(!points?.length||points.every(p=>!p[metric]))return empty('No sales recorded','Complete a checkout to populate this chart.','chart');
  const width=840,height=320,left=75,right=24,top=22,bottom=54;
  const innerW=width-left-right,innerH=height-top-bottom;
  const values=points.map(p=>Number(p[metric]||0)),max=Math.max(1,...values);
  const scale=metric==='revenue'?Math.ceil(max/20)*20:Math.ceil(max/4)*4;
  const x=i=>left+innerW*(i+.5)/points.length;
  const y=value=>top+innerH-(value/scale)*innerH;
  let chart=`<svg class="analytics-svg" id="custom-analytics-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${h(chartLabels[metric])} for ${h(state.analytics?.period_label||'selected period')}">`;
  for(let tick=0;tick<=4;tick++){
    const v=scale*tick/4,py=y(v);
    chart+=`<line x1="${left}" y1="${py}" x2="${width-right}" y2="${py}" stroke="#e5eee8" stroke-width="1"/>`;
    chart+=`<text x="${left-14}" y="${py+4}" text-anchor="end" font-size="11" fill="#789085">${h(metric==='revenue'?money(v).replace('.00',''):Math.round(v))}</text>`;
  }
  const labelStep=points.length>17?5:points.length>11?2:1;
  points.forEach((point,i)=>{
    if(i%labelStep===0 || i===points.length-1)chart+=`<text x="${x(i)}" y="${height-25}" text-anchor="middle" font-size="10" fill="#70857a">${h(point.label)}</text>`;
  });
  if(type==='bar'){
    const barW=Math.min(44,innerW/points.length*.72);
    points.forEach((p,i)=>{
      const value=values[i], yy=y(value);
      chart+=`<rect x="${x(i)-barW/2}" y="${yy}" width="${barW}" height="${Math.max(0,top+innerH-yy)}" rx="4" fill="#398f79"><title>${h(p.label)}: ${h(metric==='revenue'?money(value):value)}</title></rect>`;
    });
  }else{
    const coordinates=values.map((v,i)=>`${x(i)},${y(v)}`).join(' ');
    const area=`${left+innerW/(2*points.length)},${top+innerH} ${coordinates} ${x(points.length-1)},${top+innerH}`;
    chart+=`<polygon points="${area}" fill="#e8f5ee" opacity=".8"/><polyline points="${coordinates}" fill="none" stroke="#328b71" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`;
    points.forEach((p,i)=>{chart+=`<circle cx="${x(i)}" cy="${y(values[i])}" r="4" fill="#328b71" stroke="white" stroke-width="1.7"><title>${h(p.label)}: ${h(metric==='revenue'?money(values[i]):values[i])}</title></circle>`;});
  }
  return chart+'</svg>';
}

/** Create a horizontal bar chart for category inventory or top sold products. */
function categoryBarSvg(items,labelKey,valueKey,svgId='custom-analytics-svg'){
  const data=items.filter(x=>Number(x[valueKey])>0).slice(0,8);
  if(!data.length)return empty('No data yet','Add products or record sales to generate a chart.','chart');
  const width=840,height=Math.max(280,data.length*46+60),left=185,right=65,top=20;
  const max=Math.max(...data.map(i=>Number(i[valueKey]))),w=width-left-right;
  let chart=`<svg class="analytics-svg" id="${svgId}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${h(chartLabels[state.analyticsMetric]||'Products')} chart">`;
  data.forEach((row,i)=>{
    const y=top+i*46,value=Number(row[valueKey]),barWidth=value/max*w;
    const name=String(row[labelKey]);
    chart+=`<text x="${left-13}" y="${y+22}" text-anchor="end" font-size="12" fill="#476457">${h(name.length>22?name.slice(0,21)+'…':name)}</text>`;
    chart+=`<rect x="${left}" y="${y+8}" rx="7" width="${w}" height="23" fill="#edf3ef"/>`;
    chart+=`<rect x="${left}" y="${y+8}" rx="7" width="${barWidth}" height="23" fill="${chartPalette[i%chartPalette.length]}"><title>${h(name)}: ${h(value)}</title></rect>`;
    chart+=`<text x="${left+w+11}" y="${y+25}" font-size="12" fill="#44685a" font-weight="700">${h(value)}</text>`;
  });
  return chart+'</svg>';
}

/** Draw a doughnut chart for today's inventory categories or historical best sellers. */
function doughnutSvg(items,labelKey,valueKey,svgId='custom-analytics-svg'){
  const data=items.filter(x=>Number(x[valueKey])>0).slice(0,8);
  if(!data.length)return empty('No data yet','Add products or record sales to generate a chart.','chart');
  const sum=data.reduce((n,r)=>n+Number(r[valueKey]),0),circ=2*Math.PI*86;
  let used=0;
  let result=`<svg class="analytics-svg" id="${svgId}" viewBox="0 0 840 320" role="img" aria-label="Distribution of ${h(valueKey)}">`;
  result+=`<circle cx="210" cy="160" r="86" fill="none" stroke="#edf3ef" stroke-width="35"/>`;
  data.forEach((item,i)=>{
    const ratio=Number(item[valueKey])/sum,len=ratio*circ;
    result+=`<circle cx="210" cy="160" r="86" fill="none" stroke="${chartPalette[i%chartPalette.length]}" stroke-width="35" stroke-dasharray="${len} ${circ-len}" stroke-dashoffset="${-used*circ}" transform="rotate(-90 210 160)"><title>${h(item[labelKey])}: ${item[valueKey]} (${Math.round(ratio*100)}%)</title></circle>`;
    used+=ratio;
    const lx=415,ly=60+i*30;
    result+=`<rect x="${lx}" y="${ly-11}" rx="4" width="15" height="15" fill="${chartPalette[i%chartPalette.length]}"/><text x="${lx+24}" y="${ly+1}" font-size="12" fill="#405e50">${h(String(item[labelKey]).slice(0,26))} · ${h(item[valueKey])}</text>`;
  });
  result+=`<text x="210" y="156" text-anchor="middle" font-size="30" font-weight="800" fill="#254a3c">${sum}</text><text x="210" y="180" text-anchor="middle" font-size="12" fill="#718d7e">total ${h(valueKey)}</text>`;
  return result+'</svg>';
}

/** Select the correct graph dataset, honoring valid metric/chart combinations. */
function generatedChart(){
  const analytics=state.analytics;
  if(!analytics)return empty('Loading analytics','Fetching your store data.','chart');
  const metric=state.analyticsMetric,type=state.analyticsType;
  if(['revenue','transactions','units'].includes(metric))return timeseriesSvg(analytics.series,metric,type==='bar'?'bar':'line');
  if(metric==='categories')return type==='donut'?doughnutSvg(analytics.categories,'category','units'):categoryBarSvg(analytics.categories,'category','units');
  if(metric==='top')return type==='donut'?doughnutSvg(analytics.top_products,'name','units_sold'):categoryBarSvg(analytics.top_products,'name','units_sold');
  return '';
}

/** Render charts on demand; values are real store records, never sample data. */
function analyticsView(){
  const a=state.analytics;
  if(!a)return empty('Loading analytics','Please refresh to load your data.','chart');
  const summary=a.summary;
  const options=[['revenue','Sales revenue'],['transactions','Transactions'],['units','Units sold'],['categories','Inventory by category'],['top','Best-selling products']];
  const isTime=['revenue','transactions','units'].includes(state.analyticsMetric);
  const allowed=isTime?[['line','Line chart'],['bar','Bar chart']]:[['bar','Bar chart'],['donut','Doughnut chart']];
  return `<div class="page-heading"><div><span class="eyebrow">DATA & INSIGHTS</span><h1>Analytics studio</h1><p>Generate charts from actual transactions and active inventory at ${h(state.store?.name||'your store')}.</p></div><button class="btn secondary" data-action="analytics-refresh">${icon('refresh','sm')} Refresh data</button></div>
    <div class="analytics-note">${icon('shield','sm')} Private to your store · Owner and Manager access · Reporting dates use UTC</div>
    <section class="grid-cards analytics-summary">${metric('Revenue',money(summary.revenue),h(a.period_label),'dollar')}${metric('Transactions',summary.transactions,'Completed checkouts','cart','blue')}${metric('Units sold',summary.units_sold,'Products purchased','products','amber')}${metric('Average sale',money(summary.average_sale),'Revenue per checkout','trend','purple')}</section>
    <section class="panel analytics-main"><div class="panel-heading"><div><strong>Custom chart generator</strong><p>Change the metric, time period, or graph type to explore your data.</p></div><button class="btn secondary small" data-action="analytics-download">${icon('download','sm')} Download chart (SVG)</button></div>
      <div class="analytics-controls"><label>Metric<select class="filter-select" id="analytics-metric">${options.map(([v,label])=>`<option value="${v}" ${state.analyticsMetric===v?'selected':''}>${h(label)}</option>`).join('')}</select></label>
      <label>Time range<select class="filter-select" id="analytics-period">${[['7d','7 days'],['30d','30 days'],['12m','12 months']].map(([v,label])=>`<option value="${v}" ${state.analyticsPeriod===v?'selected':''}>${label}</option>`).join('')}</select></label>
      <label>Chart type<select class="filter-select" id="analytics-type">${allowed.map(([v,label])=>`<option value="${v}" ${state.analyticsType===v?'selected':''}>${label}</option>`).join('')}</select></label></div>
      <div class="analytics-chart-container" id="analytics-chart-container">${generatedChart()}</div>
      <div class="analytics-chart-footer">${h(isTime?'Revenue reflects recorded completed sales, not profit.':'Inventory category totals reflect current active items; best sellers reflect the selected sales period.')}</div>
    </section>
    <div class="analytics-duo">
      <section class="panel"><div class="panel-heading"><div><strong>Best sellers</strong><p>Units sold · ${h(a.period_label)}</p></div></div><div class="analytics-small-chart">${categoryBarSvg(a.top_products,'name','units_sold','analytics-top-svg')}</div></section>
      <section class="panel"><div class="panel-heading"><div><strong>Inventory mix</strong><p>Current available units by category</p></div></div><div class="analytics-small-chart">${doughnutSvg(a.categories,'category','units','analytics-inventory-svg')}</div></section>
    </div>`;
}

/** Re-fetch only when changing report dates; other selections render immediately. */
async function changeAnalytics(control){
  if(!privileged())return;
  if(control.id==='analytics-period'){
    const old=state.analyticsPeriod;
    state.analyticsPeriod=control.value;
    try{await fetchAnalytics();}catch(error){state.analyticsPeriod=old;toast(error.message,true);return;}
  }
  if(control.id==='analytics-metric'){
    state.analyticsMetric=control.value;
    state.analyticsType=['revenue','transactions','units'].includes(control.value)?'line':'bar';
  }
  if(control.id==='analytics-type')state.analyticsType=control.value;
  renderApp();
}

/** Save the currently rendered inline SVG graph to the user's computer. */
function downloadChart(){
  const svg=document.querySelector('#custom-analytics-svg');
  if(!svg){toast('There is no chart data to export yet.',true);return;}
  const copy=svg.cloneNode(true);
  copy.setAttribute('xmlns','http://www.w3.org/2000/svg');
  copy.removeAttribute('class');
  const file=new Blob([new XMLSerializer().serializeToString(copy)],{type:'image/svg+xml;charset=utf-8'});
  const url=URL.createObjectURL(file);
  const link=document.createElement('a');link.href=url;
  link.download=`stockwise-${state.analyticsMetric}-${state.analyticsPeriod}.svg`;
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),2500);
  toast('Chart saved as SVG.');
}

/** Owner-only team management view; role enforcement also occurs on the server. */
function teamView() {return `<div class="page-heading"><div><span class="eyebrow">STORE ADMINISTRATION</span><h1>Team access</h1><p>Invite employees and control what each person can do at your store.</p></div><button class="btn" data-action="new-user">${icon('plus','sm')} Add team member</button></div>
    <div class="panel"><div class="panel-heading"><div><strong>People in your store</strong><p>Only the store owner can manage roles and accounts</p></div><span class="tag green">${state.team.length} accounts</span></div>${state.team.length?`<div class="table-wrap"><table class="simple-table"><thead><tr><th>Member</th><th>Email</th><th>Role</th><th>Status</th><th>Action</th></tr></thead><tbody>${state.team.map(u=>`<tr><td><div class="item-cell"><span class="avatar">${h(initials(u.full_name))}</span><div><span class="table-title">${h(u.full_name)}</span><span class="table-subtitle">${u.id===state.user.id?'You':'Team member'}</span></div></div></td><td>${h(u.email)}</td><td>${u.role==='owner'?'<span class="tag green">Owner</span>':`<select class="filter-select" data-role-select="${u.id}" aria-label="Role for ${h(u.full_name)}"><option value="manager" ${u.role==='manager'?'selected':''}>Manager</option><option value="staff" ${u.role==='staff'?'selected':''}>Staff</option></select>`}</td><td>${u.is_active?'<span class="tag green">Active</span>':'<span class="tag danger">Inactive</span>'}</td><td>${u.role==='owner'?'<span class="muted">Protected</span>':`<button class="btn secondary small" data-action="toggle-user" data-id="${u.id}">${u.is_active?'Deactivate':'Reactivate'}</button>`}</td></tr>`).join('')}</tbody></table></div>`:empty('No team members','Create an employee account to get started.','users')}</div>
    <div class="panel" style="margin-top:20px"><div class="panel-heading"><strong>Permission guide</strong></div><div class="panel-body" style="display:grid;gap:13px"><div><b>Owner</b><p class="muted smalltext">Full access, including team management and product editing.</p></div><div><b>Manager</b><p class="muted smalltext">Inventory, pricing, checkout, and sales reports; cannot manage users.</p></div><div><b>Staff</b><p class="muted smalltext">View inventory, see alerts, and record customer sales only.</p></div></div></div>`;}

/** Format the changed fields from one audit event for the history table. */
function historyDetails(event){
  const changes=event.changes||{};
  if(changes.product)return 'New product registered';
  const fields=Object.entries(changes).map(([key,value])=>{
    const fmt=v=>typeof v==='object'?JSON.stringify(v):String(v??'—');
    if(value && Object.prototype.hasOwnProperty.call(value,'before'))return `${key.replaceAll('_',' ')}: ${fmt(value.before)} → ${fmt(value.after)}`;
    return key;
  });
  return fields.join(' · ') || event.reason || 'Product photo changed';
}
/** Display the append-only owner/manager activity log. */
function historyView(){return `<div class="page-heading"><div><span class="eyebrow">ACCOUNTABILITY</span><h1>Inventory history</h1><p>Every product edit, sale, import, and image change is recorded with the employee responsible.</p></div><button class="btn secondary" data-action="reload-history">${icon('refresh','sm')} Refresh history</button></div>
  <section class="panel"><div class="panel-heading"><div><strong>Recent activity</strong><p>Showing the latest ${state.history.length} store events</p></div><span class="tag green">Owner & manager only</span></div>${state.history.length?`<div class="table-wrap"><table class="simple-table"><thead><tr><th>Date</th><th>Product</th><th>Action</th><th>Employee</th><th>Details</th></tr></thead><tbody>${state.history.map(e=>`<tr><td>${shortDate(e.created_at)}<div class="table-subtitle">${h(new Date(e.created_at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}))}</div></td><td><b>${h(e.product_name)}</b></td><td><span class="tag">${h(e.action.replaceAll('_',' '))}</span></td><td>${h(e.user_name)}</td><td class="history-detail">${h(historyDetails(e))}</td></tr>`).join('')}</tbody></table></div>`:empty('No activity yet','Product changes and sales will appear here.','history')}</section>`;}
/** Allow owners/managers to check a spreadsheet before importing products. */
function importModal(){if(!privileged())return;state.importFile=null;openModal('Import inventory','Upload a CSV or Excel file with Stockwise product columns. Existing SKUs will not be overwritten.',`<div class="modal-body"><p class="field-help">First export your inventory to get an example file with the correct column names. Maximum 500 products / 2 MB per upload.</p><div class="form-field" style="margin-top:18px"><label for="inventory-file">CSV or Excel file (.csv / .xlsx)</label><input class="input" id="inventory-file" type="file" accept=".csv,.xlsx" aria-label="Inventory spreadsheet"></div><div id="import-preview" style="margin-top:14px"></div></div><div class="modal-foot"><button class="btn secondary" data-action="close-modal">Cancel</button><button class="btn secondary" data-action="import-preview">${icon('search','sm')} Preview</button><button class="btn" data-action="import-commit" id="import-confirm" disabled>Import valid products</button></div>`,'');}
/** Validate or commit the file the user has selected, with error feedback. */
async function processImport(commit){
  const field=document.querySelector('#inventory-file');
  const file=field?.files?.[0];
  if(!file)throw new Error('Choose a CSV or Excel file first.');
  if(commit && state.importFile!==file)throw new Error('Preview this file again before importing.');
  const result=await uploadApi(`/inventory/import?preview=${!commit}`,file);
  const output=document.querySelector('#import-preview');
  if(!output)return;
  if(commit){closeModal();await refreshData();renderApp();toast(`${result.imported_count} products imported successfully.`);return;}
  state.importFile=file;
  output.innerHTML=`<div class="result-box"><strong>${result.valid_count} valid products</strong><p>${result.errors.length?`${result.errors.length} problem(s) found. Fix them before importing.`:'The file is ready to import.'}</p>${result.preview.length?`<div class="import-sample">${result.preview.map(p=>`<div>${h(p.sku)} · ${h(p.name)} · ${money(p.price)} · ${p.quantity} units</div>`).join('')}</div>`:''}${result.errors.length?`<div class="import-errors">${result.errors.map(e=>`<div>Row ${e.row}: ${h(e.error)}</div>`).join('')}</div>`:''}</div>`;
  const button=document.querySelector('#import-confirm');
  if(button)button.disabled=!!result.errors.length || !result.valid_count;
}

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
    <div class="form-field span-2"><label for="product-photo">Product photo (optional)</label><input class="input" id="product-photo" name="photo" type="file" accept="image/png,image/jpeg,image/webp"><span class="field-help">JPEG, PNG, or WebP. Maximum 5 MB. You can replace the photo later.</span>${p?.has_image?`<div style="margin-top:9px"><button type="button" class="btn secondary small" data-action="remove-image" data-id="${p.id}">Remove current photo</button></div>`:''}</div>
    <div class="span-2"><button type="button" class="btn secondary small" data-action="price-hint">${icon('sparkle','sm')} Suggest a price</button><div id="price-suggestion-result" aria-live="polite"></div></div>
    </div></div><div class="modal-foot">${p?`<button type="button" class="btn ghost" data-action="archive-product" data-id="${p.id}" style="color:var(--red);margin-right:auto">${icon('trash','sm')} Archive</button>`:''}<button type="button" class="btn secondary" data-action="close-modal">Cancel</button><button class="btn" type="submit">${p?'Save changes':'Add product'}</button></div></form>`;
    openModal(p?'Edit product':'Add a new product',p?'Update product information or check a suggested price.':'Fill in the details to add the product to your inventory.',body,'');}
/** Owner-only form for creating employee accounts. */
function userModal() {if(!isOwner())return;openModal('Add team member','Create a manager or staff login for your store.',`<form data-form="user"><div class="modal-body"><div class="field-grid"><div class="form-field span-2"><label>Full name</label><input class="input" name="full_name" placeholder="Employee name" required></div><div class="form-field span-2"><label>Email address</label><input class="input" type="email" name="email" placeholder="staff@yourstore.com" required></div><div class="form-field span-2"><label>Temporary password</label><input class="input" name="password" type="password" minlength="8" placeholder="At least 8 characters" required></div><div class="form-field span-2"><label>Access level</label><select class="select" name="role"><option value="staff">Staff — checkout and view only</option><option value="manager">Manager — inventory and reports</option></select></div></div></div><div class="modal-foot"><button type="button" class="btn secondary" data-action="close-modal">Cancel</button><button class="btn" type="submit">Create account</button></div></form>`,'',{narrow:true});}
/** Switch sections, fetching owner-only team data on demand. */
async function navigate(next) {if(!navLinks().some(x=>x.id===next))return;state.view=next;state.navOpen=false;if(next==='team') {try{state.team=await api('/users');}catch(e){toast(e.message,true);return;}}if(next==='history'){try{state.history=await api('/inventory/events');}catch(e){toast(e.message,true);return;}}if(next==='analytics'){try{await fetchAnalytics();}catch(e){toast(e.message,true);return;}}renderApp();if(next==='checkout'&&state.cart.size)updateRecommendations();window.scrollTo({top:0,behavior:'instant'});}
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
async function submitProduct(form){const f=formObject(form);const id=form.dataset.id;const photo=form.querySelector('#product-photo')?.files?.[0];delete f.photo;const body={...f,price:Number(f.price),quantity:Number(f.quantity),low_stock_threshold:Number(f.low_stock_threshold),tags:f.tags.split(',').map(x=>x.trim()).filter(Boolean)};return saveProduct(id,body,photo);}
/** Save product information first and attach its private image when selected. */
async function saveProduct(id,body,photo){const product=await api(id?`/products/${id}`:'/products',{method:id?'PATCH':'POST',body});let uploadError='';if(photo){try{await uploadApi(`/products/${product.id}/image`,photo);clearImageCache(product.id);}catch(e){uploadError=e.message;}}closeModal();await refreshData();renderApp();toast(id?'Product updated successfully.':'Product added to inventory.');if(uploadError)toast(`Product saved, but the photo failed: ${uploadError}`,true);}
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
  case 'import-products':importModal();break;
  case 'import-preview':await processImport(false);break;
  case 'import-commit':await processImport(true);break;
  case 'export-csv':await downloadInventory('csv');break;
  case 'export-xlsx':await downloadInventory('xlsx');break;
  case 'analytics-refresh':await fetchAnalytics();renderApp();toast('Analytics updated.');break;
  case 'analytics-download':downloadChart();break;
  case 'reload-history':state.history=await api('/inventory/events');renderApp();toast('History updated.');break;
  case 'remove-image':if(window.confirm('Remove this product photo?')){await api(`/products/${id}/image`,{method:'DELETE'});clearImageCache(id);closeModal();await refreshData();renderApp();toast('Product photo removed.');}break;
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
document.addEventListener('input',e=>{if(e.target.id==='inventory-search'){state.search=e.target.value;const results=document.querySelector('#inventory-results');if(results)results.innerHTML=inventoryRows();hydrateImages();const count=document.querySelector('#inventory-count');if(count)count.textContent=`${filteredProducts().length} products`;}if(e.target.id==='checkout-search'){state.checkoutSearch=e.target.value;const root=document.querySelector('#pick-list');if(root)root.innerHTML=checkoutList();hydrateImages();}});
/** Apply filters or an owner's employee-role change. */
document.addEventListener('change',async e=>{if(e.target.id==='category-filter'||e.target.id==='low-filter'){state.category=document.querySelector('#category-filter')?.value||'';state.lowOnly=!!document.querySelector('#low-filter')?.checked;const results=document.querySelector('#inventory-results');if(results)results.innerHTML=inventoryRows();hydrateImages();const count=document.querySelector('#inventory-count');if(count)count.textContent=`${filteredProducts().length} products`;}if(e.target.id==='inventory-file'){state.importFile=null;const button=document.querySelector('#import-confirm');if(button)button.disabled=true;const box=document.querySelector('#import-preview');if(box)box.innerHTML='';}if(['analytics-period','analytics-metric','analytics-type'].includes(e.target.id)){await changeAnalytics(e.target);return;}if(e.target.matches('[data-role-select]')){const id=Number(e.target.dataset.roleSelect);try{await api(`/users/${id}`,{method:'PATCH',body:{role:e.target.value}});state.team=await api('/users');renderApp();toast('Team member role updated.');}catch(err){toast(err.message,true);state.team=await api('/users');renderApp();}}});
/** Escape closes dialogs; no backdrop click can accidentally submit a form. */
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeModal();});

boot();
