const jsonServer = require('json-server');
const app = jsonServer.create();
const router = jsonServer.router('db.json');
const db = router.db;
const PORT = process.env.PORT || 3000;

app.use(jsonServer.defaults());
app.use(jsonServer.bodyParser);

const ok = (res, message, data = null, meta) => res.json({ success: true, message, data, ...(meta ? { meta } : {}) });
const fail = (res, status, message, errors) => res.status(status).json({ success: false, message, ...(errors ? { errors } : {}) });
const now = () => new Date().toISOString();
const id = (name) => {
  const x = db.get(name).value();
  return x.length ? Math.max(...x.map(v => +v.id || 0)) + 1 : 1;
};
const user = () => db.get('users').find({ id: 12 }).value();
const prop = (value) => db.get('properties').find(p => String(p.id) === String(value) || p.slug === value).value();
const card = (p) => ({
  id: p.id, title: p.title, slug: p.slug, purpose: p.purpose, property_type: p.property_type,
  price: p.price, currency: p.currency, price_unit: p.price_unit, status: p.status,
  address: p.address, bedrooms: p.bedrooms, bathrooms: p.bathrooms, size_sqm: p.size_sqm,
  is_featured: p.is_featured, is_saved: p.is_saved || false, rating: p.rating,
  cover_image_url: p.images?.find(i => i.is_cover)?.url || p.images?.[0]?.url || null
});
const ownerProps = () => db.get('properties').filter(p => p.owner.id === user().id).value();

// PUBLIC
app.get('/api/v1/home', (req, res) => {
  const ps = db.get('properties').filter({ status: 'ACTIVE' }).value();
  ok(res, 'Home data retrieved successfully.', {
    featured_properties: ps.filter(p => p.is_featured).map(card),
    popular_locations: db.get('locations').value(),
    property_types: ['ROOM', 'HOME', 'CONDO', 'APARTMENT', 'VILLA', 'LAND']
  });
});

app.get('/api/v1/properties', (req, res) => {
  const q = req.query;
  let ps = db.get('properties').filter({ status: 'ACTIVE' }).value();
  if (q.search) { const s = q.search.toLowerCase(); ps = ps.filter(p => `${p.title} ${p.address} ${p.description}`.toLowerCase().includes(s)); }
  if (q.province) ps = ps.filter(p => p.province.toLowerCase() === q.province.toLowerCase());
  if (q.district) ps = ps.filter(p => p.district.toLowerCase() === q.district.toLowerCase());
  if (q.property_type) ps = ps.filter(p => p.property_type === q.property_type);
  if (q.purpose) ps = ps.filter(p => p.purpose === q.purpose);
  if (q.min_price) ps = ps.filter(p => p.price >= +q.min_price);
  if (q.max_price) ps = ps.filter(p => p.price <= +q.max_price);
  if (q.bedrooms) ps = ps.filter(p => p.bedrooms >= +q.bedrooms);
  if (q.bathrooms) ps = ps.filter(p => p.bathrooms >= +q.bathrooms);
  if (q.sort_by === 'price_asc') ps.sort((a,b) => a.price-b.price);
  else if (q.sort_by === 'price_desc') ps.sort((a,b) => b.price-a.price);
  else ps.sort((a,b) => new Date(b.listed_at)-new Date(a.listed_at));
  const page = Math.max(+q.page || 1, 1), size = Math.max(+q.size || 12, 1), total = ps.length;
  ok(res, 'Properties retrieved successfully.', ps.slice((page-1)*size, page*size).map(card), { current_page: page, per_page: size, total, total_pages: Math.max(Math.ceil(total/size),1) });
});

app.get('/api/v1/properties/:value/similar', (req, res) => {
  const p = prop(req.params.value); if (!p) return fail(res,404,'Property not found.');
  const ps = db.get('properties').filter(x => x.status === 'ACTIVE' && x.id !== p.id && (x.province === p.province || x.property_type === p.property_type)).take(+(req.query.limit || 4)).value();
  ok(res,'Similar properties retrieved successfully.',ps.map(card));
});
app.get('/api/v1/properties/:value', (req,res) => { const p=prop(req.params.value); return p && p.status==='ACTIVE' ? ok(res,'Property retrieved successfully.',p) : fail(res,404,'Property not found.'); });
app.get('/api/v1/locations', (req,res) => { const s=(req.query.search||'').toLowerCase(); ok(res,'Locations retrieved successfully.',db.get('locations').filter(x=>x.name.toLowerCase().includes(s)).value()); });
app.get('/api/v1/help/topics', (req,res) => ok(res,'Help topics retrieved successfully.',db.get('helpTopics').value()));
app.get('/api/v1/faqs', (req,res) => { let x=db.get('faqs').value(),s=(req.query.search||'').toLowerCase(); if(s)x=x.filter(v=>(v.question+' '+v.answer).toLowerCase().includes(s)); if(req.query.topic_id)x=x.filter(v=>String(v.topic_id)===String(req.query.topic_id)); ok(res,'FAQs retrieved successfully.',x); });

// AUTHENTICATION (mock)
app.post('/api/v1/auth/register', (req,res) => {
  const {full_name,email,phone_number='',password,password_confirmation}=req.body;
  if(!full_name||!email||!password||password!==password_confirmation)return fail(res,422,'Validation failed.',{form:'Please provide valid registration data.'});
  if(db.get('users').find({email}).value())return fail(res,422,'Validation failed.',{email:'Email already exists.'});
  const u={id:id('users'),full_name,email,phone_number,role:'USER',seller_status:null,auth_provider:'LOCAL',created_at:now()}; db.get('users').push(u).write();
  res.status(201).json({success:true,message:'Registration successful.',data:{user:u,access_token:'mock-jwt-token',token_type:'Bearer',expires_in:86400000}});
});
app.post('/api/v1/auth/login', (req,res) => { const {email,password,remember_me=false}=req.body; if(!email||!password)return fail(res,422,'Validation failed.',{form:'Email and password are required.'}); const u=db.get('users').find({email}).value(); if(!u)return fail(res,401,'Invalid email or password.'); ok(res,'Login successful.',{user:u,access_token:'mock-jwt-token',token_type:'Bearer',expires_in:remember_me?2592000000:86400000}); });
app.get('/api/v1/auth/me',(req,res)=>ok(res,'Current user retrieved successfully.',user()));
app.post('/api/v1/auth/logout',(req,res)=>ok(res,'Logout successful.'));
app.post('/api/v1/auth/forgot-password',(req,res)=>ok(res,'If the email exists, a password reset link has been sent.'));
app.post('/api/v1/auth/reset-password',(req,res)=>ok(res,'Password reset successful. You can now log in.'));
app.get('/api/v1/auth/google/mock',(req,res)=>ok(res,'Mock Google login successful.',{user:user(),access_token:'mock-google-jwt-token',token_type:'Bearer',expires_in:86400000}));

// FAVORITES + INQUIRIES
app.get('/api/v1/me/favorites',(req,res)=>{const ids=db.get('favorites').filter({user_id:user().id}).map('property_id').value();ok(res,'Favorite properties retrieved successfully.',db.get('properties').filter(p=>ids.includes(p.id)).value().map(card));});
app.post('/api/v1/properties/:propertyId/favorites',(req,res)=>{const p=prop(req.params.propertyId);if(!p)return fail(res,404,'Property not found.');if(!db.get('favorites').find({user_id:user().id,property_id:p.id}).value())db.get('favorites').push({id:id('favorites'),user_id:user().id,property_id:p.id,created_at:now()}).write();res.status(201);ok(res,'Property saved successfully.',{property_id:p.id,is_saved:true});});
app.delete('/api/v1/properties/:propertyId/favorites',(req,res)=>{db.get('favorites').remove({user_id:user().id,property_id:+req.params.propertyId}).write();ok(res,'Property removed from saved list.',{property_id:+req.params.propertyId,is_saved:false});});
app.post('/api/v1/properties/:propertyId/inquiries',(req,res)=>{const p=prop(req.params.propertyId),{message,contact_method}=req.body;if(!p)return fail(res,404,'Property not found.');if(!message||!contact_method)return fail(res,422,'Validation failed.',{form:'Message and contact method are required.'});const x={id:id('inquiries'),property_id:p.id,user_id:user().id,message,contact_method,status:'SENT',created_at:now()};db.get('inquiries').push(x).write();res.status(201);ok(res,'Inquiry sent successfully.',x);});

// SELLER REQUEST
app.post('/api/v1/seller-requests',(req,res)=>{const {full_name,email,phone_number,position,business_name='',reason,agree_terms}=req.body;if(!full_name||!email||!phone_number||!position||!reason||!agree_terms)return fail(res,422,'Validation failed.',{form:'Please fill all required fields.'});const x={id:id('sellerRequests'),user_id:user().id,full_name,email,phone_number,position,business_name,reason,status:'PENDING',submitted_at:now()};db.get('sellerRequests').push(x).write();res.status(201);ok(res,'Seller request submitted. Please wait for admin review.',x);});
app.get('/api/v1/me/seller-request',(req,res)=>ok(res,'Seller request retrieved successfully.',db.get('sellerRequests').find({user_id:user().id}).value()||null));

// SELLER DASHBOARD + PROPERTY CRUD
app.get('/api/v1/seller/dashboard',(req,res)=>{const ps=ownerProps();ok(res,'Seller dashboard retrieved successfully.',{seller_status:user().seller_status,total_properties:ps.length,active_count:ps.filter(p=>p.status==='ACTIVE').length,pending_count:ps.filter(p=>p.status==='PENDING').length,draft_count:ps.filter(p=>p.status==='DRAFT').length,sold_rented_count:ps.filter(p=>p.status==='SOLD_RENTED').length,total_views:ps.reduce((n,p)=>n+(p.view_count||0),0),total_inquiries:ps.reduce((n,p)=>n+(p.inquiry_count||0),0)});});
app.get('/api/v1/seller/properties',(req,res)=>{let ps=ownerProps();if(req.query.status)ps=ps.filter(p=>p.status===req.query.status);const page=+req.query.page||1,size=+req.query.size||10;ok(res,'Seller properties retrieved successfully.',ps.slice((page-1)*size,page*size),{current_page:page,per_page:size,total:ps.length,total_pages:Math.max(Math.ceil(ps.length/size),1)});});
app.post('/api/v1/seller/properties',(req,res)=>{const b=req.body;if(!b.title||!b.property_type||!b.purpose||!b.price||!b.province)return fail(res,422,'Validation failed.',{form:'title, property_type, purpose, price, and province are required.'});const n=id('properties'),slug=b.title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'')+'-'+n;const p={id:n,title:b.title,slug,property_type:b.property_type,purpose:b.purpose,price:+b.price,currency:'USD',price_unit:b.price_unit||'MONTH',status:b.status||'DRAFT',province:b.province,district:b.district||'',commune:b.commune||'',address:b.address||'',latitude:b.latitude||null,longitude:b.longitude||null,description:b.description||'',bedrooms:+(b.bedrooms||0),bathrooms:+(b.bathrooms||0),size_sqm:+(b.size_sqm||0),floor:+(b.floor||0),furnished:!!b.furnished,age_years:+(b.age_years||0),amenities:b.amenity_codes||[],images:[],is_featured:false,is_saved:false,rating:0,view_count:0,inquiry_count:0,listed_at:now(),owner:user()};db.get('properties').push(p).write();res.status(201);ok(res,p.status==='DRAFT'?'Property saved as draft successfully.':'Property created successfully.',p);});
app.put('/api/v1/seller/properties/:propertyId',(req,res)=>{const p=prop(req.params.propertyId);if(!p)return fail(res,404,'Property not found.');if(p.owner.id!==user().id)return fail(res,403,'You cannot update this property.');const x={...req.body,updated_at:now()};if(x.amenity_codes){x.amenities=x.amenity_codes;delete x.amenity_codes;}db.get('properties').find({id:p.id}).assign(x).write();ok(res,'Property updated successfully.',prop(p.id));});
app.post('/api/v1/seller/properties/:propertyId/submit',(req,res)=>{const p=prop(req.params.propertyId);if(!p)return fail(res,404,'Property not found.');db.get('properties').find({id:p.id}).assign({status:'PENDING',updated_at:now()}).write();ok(res,'Property submitted for review successfully.',{id:p.id,status:'PENDING'});});
app.patch('/api/v1/seller/properties/:propertyId/status',(req,res)=>{const p=prop(req.params.propertyId);if(!p)return fail(res,404,'Property not found.');db.get('properties').find({id:p.id}).assign({status:req.body.status,updated_at:now()}).write();ok(res,'Property status updated successfully.',{id:p.id,status:req.body.status});});
app.delete('/api/v1/seller/properties/:propertyId',(req,res)=>{const p=prop(req.params.propertyId);if(!p)return fail(res,404,'Property not found.');if(!['DRAFT','REJECTED'].includes(p.status))return fail(res,400,'Only DRAFT or REJECTED property can be deleted.');db.get('properties').remove({id:p.id}).write();res.status(204).send();});

// IMAGE MOCK: send JSON { image_url, is_cover, sort_order }. Real Spring Boot will use MultipartFile.
app.post('/api/v1/seller/properties/:propertyId/images',(req,res)=>{const p=prop(req.params.propertyId),{image_url,is_cover=false,sort_order}=req.body;if(!p)return fail(res,404,'Property not found.');if(!image_url)return fail(res,422,'Validation failed.',{image_url:'A public image URL is required for mock API.'});if(is_cover)p.images.forEach(i=>i.is_cover=false);const x={id:Date.now(),url:image_url,is_cover,sort_order:+(sort_order||p.images.length+1)};p.images.push(x);db.get('properties').find({id:p.id}).assign({images:p.images}).write();res.status(201);ok(res,'Image uploaded successfully.',{...x,property_id:p.id});});
app.delete('/api/v1/seller/properties/:propertyId/images/:imageId',(req,res)=>{const p=prop(req.params.propertyId);if(!p)return fail(res,404,'Property not found.');p.images=p.images.filter(i=>String(i.id)!==String(req.params.imageId));db.get('properties').find({id:p.id}).assign({images:p.images}).write();res.status(204).send();});
app.patch('/api/v1/seller/properties/:propertyId/images/order',(req,res)=>{const p=prop(req.params.propertyId);if(!p)return fail(res,404,'Property not found.');const changes=req.body.images||[];p.images=p.images.map(i=>({...i,...(changes.find(x=>String(x.id)===String(i.id))||{})}));db.get('properties').find({id:p.id}).assign({images:p.images}).write();ok(res,'Property image order updated successfully.',p.images);});

// ============================
// ADMIN (UPDATED FOR FULL UI)
// ============================

// 1. MAIN DASHBOARD
app.get('/api/v1/admin/dashboard/stats', (req, res) => {
  const users = db.get('users').value();
  const properties = db.get('properties').value();
  ok(res, 'Dashboard stats retrieved.', {
    cards: {
      total_users: users.length,
      seekers_count: users.filter(u => u.role === 'USER').length,
      owners_count: users.filter(u => u.role === 'SELLER').length,
      user_growth: 12.5,
      total_owners: users.filter(u => u.role === 'SELLER').length,
      pending_owners: 18,
      churn_rate: 0.8,
      owner_growth: 3.2,
      total_listings: properties.length,
      pending_listings: properties.filter(p => p.status === 'PENDING').length,
      active_percentage: 92,
      monthly_revenue: 42850.00,
      last_month_revenue: 38000.00
    },
    platform_growth_chart: {
      labels: ['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7', 'W8', 'W9', 'W10', 'W11', 'W12'],
      user_signups: [400, 450, 600, 580, 720, 850, 950, 900, 1100, 1250, 1400, 1550],
      listings_added: [200, 250, 310, 280, 420, 390, 510, 480, 600, 580, 720, 850]
    },
    revenue_source_chart: [
      { name: 'Seller Fees', value: 45 },
      { name: 'Agent Plans', value: 25 },
      { name: 'Promotion', value: 20 },
      { name: 'Ads', value: 10 }
    ]
  });
});

// 2. USERS PAGE
app.get('/api/v1/admin/users/stats', (req, res) => {
  const users = db.get('users').value();
  ok(res, 'User stats retrieved.', {
    total_users: users.length, total_users_trend: 12.5,
    total_owners: users.filter(u => u.role === 'SELLER').length, total_owners_trend: 3.2,
    agents: 3284, agents_trend: 10.7,
    active_this_month: 6125, active_trend: 9.5
  });
});

app.get('/api/v1/admin/users', (req, res) => {
  const q = req.query;
  let us = db.get('users').value();
  if (q.search) us = us.filter(u => `${u.full_name} ${u.email} ${u.phone_number}`.toLowerCase().includes(q.search.toLowerCase()));
  if (q.role && q.role !== 'All Roles') us = us.filter(u => u.role.toLowerCase() === q.role.toLowerCase());
  if (q.status && q.status !== 'All Status') us = us.filter(u => (u.account_status || 'Active').toLowerCase() === q.status.toLowerCase());
  
  const mapped = us.map(u => ({
    id: u.id, user_id: `USR-100${u.id}`, name: u.full_name, email: u.email, phone: u.phone_number,
    role: u.role, status: u.account_status || 'Active', joined_date: u.created_at || now(), avatar_url: u.avatar_url
  }));
  const page = Math.max(+q.page || 1, 1), size = Math.max(+q.size || 10, 1), total = mapped.length;
  ok(res, 'Users retrieved.', mapped.slice((page-1)*size, page*size), { current_page: page, per_page: size, total, total_pages: Math.max(Math.ceil(total/size), 1) });
});

// 3. OWNERS PAGE
app.get('/api/v1/admin/owners/stats', (req, res) => {
  const owners = db.get('users').filter(u => u.role === 'SELLER').value();
  ok(res, 'Owner stats retrieved.', {
    total_owners: owners.length, total_trend: 8.3,
    active_owners: owners.filter(u => u.account_status !== 'Inactive').length, active_trend: 87.7,
    pending_owners: 98, pending_trend: 7.8,
    inactive_owners: 56, inactive_trend: -4.5
  });
});

app.get('/api/v1/admin/owners', (req, res) => {
  const q = req.query;
  let owners = db.get('users').filter(u => u.role === 'SELLER').value();
  if (q.search) owners = owners.filter(u => `${u.full_name} ${u.email}`.toLowerCase().includes(q.search.toLowerCase()));
  
  const mapped = owners.map(o => ({
    id: o.id, owner_id: `OWN-100${o.id}`, name: o.full_name, email: o.email, phone: o.phone_number,
    plan: 'Business', // Mocked as per UI
    properties_count: db.get('properties').filter(p => p.owner?.id === o.id).value().length || Math.floor(Math.random() * 30),
    joined_date: o.created_at || now(), status: o.account_status || 'Active'
  }));
  const page = Math.max(+q.page || 1, 1), size = Math.max(+q.size || 10, 1), total = mapped.length;
  ok(res, 'Owners retrieved.', mapped.slice((page-1)*size, page*size), { current_page: page, per_page: size, total, total_pages: Math.max(Math.ceil(total/size), 1) });
});

// 4. LISTINGS PAGE (Kept your previous working code)
app.get('/api/v1/admin/properties/stats', (req, res) => {
  const ps = db.get('properties').value();
  ok(res, 'Property statistics retrieved.', {
    total_listings: ps.length, total_trend: 14.2,
    active_listings: ps.filter(p => p.status === 'ACTIVE').length, active_trend: 12.7,
    pending_listings: ps.filter(p => p.status === 'PENDING').length, pending_trend: 8.6,
    inactive_listings: ps.filter(p => p.status === 'INACTIVE' || p.status === 'REJECTED').length, inactive_trend: -6.3
  });
});
app.get('/api/v1/admin/properties', (req, res) => {
  const q = req.query; let ps = db.get('properties').value();
  if (q.search) ps = ps.filter(p => `${p.title} ${p.address}`.toLowerCase().includes(q.search.toLowerCase()));
  const mapped = ps.map(p => ({
    id: p.id, property_code: `#LST-${p.id}`, title: p.title,
    owner_name: p.owner?.full_name || 'Unknown', owner_id: p.owner ? `OWN-${p.owner.id}` : 'N/A',
    type: p.property_type || 'Condo', location: [p.district, p.province].filter(Boolean).join(', ') || 'Unknown',
    price: p.price, status: p.status || 'PENDING', cover_image_url: p.images?.[0]?.url || null
  }));
  const page = Math.max(+q.page || 1, 1), size = Math.max(+q.size || 10, 1), total = mapped.length;
  ok(res, 'Properties retrieved.', mapped.slice((page-1)*size, page*size), { current_page: page, per_page: size, total, total_pages: Math.max(Math.ceil(total/size), 1) });
});

// Fallback & Start
app.use('/api/v1', router);
app.listen(PORT,()=>console.log(`RoomKH Mock API Running: http://localhost:${PORT}/api/v1`));