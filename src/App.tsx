import React, { useEffect, useState, useCallback } from 'react'
import { Link, NavLink, Route, Routes, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence, useReducedMotion } from 'motion/react'
import { ArrowRight, ArrowUpRight, ArrowLeft, Box, Check, ChevronDown, CircleCheck, Code2, CreditCard, FileText, Layers3, LockKeyhole, LogOut, Menu, Package, Search, ShieldCheck, ShoppingBag, Sparkles, Star, Terminal, X, Zap, Activity, BookOpen, UserRound, AlertCircle } from 'lucide-react'
import type { Session } from '@supabase/supabase-js'
import { supabase, invoke, money, type Product, type Order } from './lib'
import { FavoriteButton, WatchButton, FeatureAccount, Onboarding, useFeatures } from './StoreFeatures'
import { TipJarButton, TipJarPage } from './TipJar'
import { Profile } from './Profile'
import { CustomerTools } from './CustomerTools'
import { StoreAdmin, StaffLink } from './StoreAdmin'
import { useDisplayName, useStoreTraffic } from './AdminSignals'
import { SystemStatus } from './SystemStatus'

function DiscordIcon() {
  return <svg viewBox="0 0 24 24" width="21" height="21" fill="currentColor" aria-hidden="true"><path d="M19.7 5.4a18 18 0 0 0-4.5-1.4l-.6 1.2a16.6 16.6 0 0 0-5.2 0L8.8 4a18 18 0 0 0-4.5 1.4C1.4 9.7.6 13.9 1 18a18.4 18.4 0 0 0 5.5 2.8l1.1-1.8-1.7-.8.4-.3c3.3 1.5 8 1.5 11.4 0l.4.3-1.7.8 1.1 1.8A18.4 18.4 0 0 0 23 18c.5-4.8-.8-9-3.3-12.6ZM8.6 15.5c-1.1 0-2-1-2-2.3s.9-2.3 2-2.3 2 1 2 2.3-.9 2.3-2 2.3Zm6.8 0c-1.1 0-2-1-2-2.3s.9-2.3 2-2.3 2 1 2 2.3-.9 2.3-2 2.3Z"/></svg>
}
function Brand() {
  return <Link className="brand" to="/"><img className="brand-logo" src="/nexora-logo.png" alt=""/><span>Nexora <b>Labs</b></span></Link>
}
function Footer() {
  return <footer className="footer"><div className="footer-inner">
    <div className="footer-grid">
      <div className="footer-about"><Brand/><p>Digital products from Nexora Labs. Visit our Discord for support and community updates.</p>
        <a className="discord-invite" href="https://discord.gg/GAWF2JyM5z" target="_blank" rel="noopener noreferrer"><span className="invite-icon"><DiscordIcon/></span><span><strong>Join our Discord</strong><small>Support & community</small></span><ArrowUpRight size={17}/></a>
        <div className="footer-badges"><span><ShieldCheck size={13}/> Secure checkout</span><span><Zap size={13}/> Digital delivery</span></div>
      </div>
      <div className="footer-column"><h3>Store</h3><Link to="/products">All products</Link><Link to="/account">My library</Link></div>
      <div className="footer-column"><h3>Company</h3><Link to="/reviews">Reviews</Link><Link to="/status">Service status</Link><Link to="/blog">Blog</Link><TipJarButton/><a href="https://discord.gg/GAWF2JyM5z" target="_blank" rel="noopener noreferrer">Discord server <ArrowUpRight size={13}/></a></div>
      <div className="footer-column"><h3>Legal</h3><Link to="/legal/terms">Terms of Service</Link><Link to="/legal/privacy">Privacy Policy</Link><Link to="/legal/refunds">No-Refund Policy</Link></div>
    </div>
    <div className="footer-bottom"><span>© {new Date().getFullYear()} Nexora Labs</span><Link to="/legal/refunds">Digital sales · Refund policy</Link></div>
  </div></footer>
}
function Loader({ progress }: { progress: number }) {
  return <div className="loader" role="status"><img src="/nexora-logo.png" alt=""/><strong>Initializing Nexora</strong><div className="load-track"><i style={{ width: progress + '%' }}/></div><span>{progress}%</span></div>
}
function Access({ onLogin, error }: { onLogin: () => void; error: string }) {
  const reduce = useReducedMotion()
  return <>
    <header className="access-header"><div className="header-inner"><Brand/><div className="header-indicator"><span className="signal"/> Store access</div></div></header>
    <main className="access-main">
      <motion.section className="access-hero" initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .55 }}>
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyeline"/> NEXORA LABS STOREFRONT</div>
          <h1>Your next build<br/><span>starts here.</span></h1>
          <p>Discover digital products from Nexora Labs. Sign in to explore the catalog, manage your purchases, and access your library.</p>
          <button className="discord-button" onClick={onLogin}><DiscordIcon/> Continue with Discord <ArrowRight size={19}/></button>
          <div className="access-note"><LockKeyhole size={14}/> Discord is required to access the store</div>
          {error && <div className="error-box" role="alert"><AlertCircle size={16}/>{error}</div>}
        </div>
        <div className="art-frame">
          <div className="art-top"><span><i/> BRAND SYSTEM</span><span>FIG. 01 / NXL</span></div>
          <img className="orbit-art supplied-logo" src="/nexora-logo.png" alt="Nexora Labs official logo"/>
          <div className="art-bottom"><span>NEXORA / CORE</span><span className="art-bars">▥ ▥ ▥</span></div>
        </div>
      </motion.section>
      <section className="access-features" aria-label="Store features">
        {[{icon:ShieldCheck, title:'Discord access', text:'One account for the storefront'}, {icon:CreditCard,title:'Secure checkout',text:'Payments powered by Stripe'}, {icon:Layers3,title:'Digital library',text:'Your purchases in one place'}].map(({icon:Icon,title,text}, i)=>
          <div className="feature" key={title}><div className="feature-icon"><Icon size={22}/></div><div><h3>{title}</h3><p>{text}</p></div><span className="feature-index">0{i+1}</span></div>)}
      </section>
    </main><Footer/>
  </>
}
const nav = [['/','Home'],['/products','Products'],['/reviews','Reviews'],['/status','Status'],['/blog','Blog']]
type CartItem = { id: string; quantity: number }
function StoreHeader({ session, cartCount, openCart, signOut }: { session: Session; cartCount: number; openCart: () => void; signOut: () => void }) {
  const {notices}=useFeatures()
  const [menu,setMenu]=useState(false)
  const [account,setAccount]=useState(false)
  const loc=useLocation()
  useEffect(()=>{setMenu(false);setAccount(false)},[loc.pathname])
  const displayName=useDisplayName(session.user.id)
  const name=displayName || session.user.user_metadata?.full_name || session.user.user_metadata?.name || 'Account'
  return <header className="store-header"><div className="store-nav"><Brand/><nav className={menu?'nav-links expanded':'nav-links'}>{nav.map(([path,label])=><NavLink key={path} to={path} end={path==='/'}>{label}</NavLink>)}</nav><div className="nav-actions"><div className="account-wrap"><button className="account-button" onClick={()=>setAccount(!account)} aria-expanded={account}><UserRound size={16}/><span>{name}</span><ChevronDown size={14}/></button>{account&&<div className="account-menu"><Link to="/account">My account {notices.some(n=>!n.read)&&<i className="unread-dot"/>}</Link><Link to="/orders">Orders & delivery</Link><Link to="/wishlist">Wishlist</Link><Link to="/customer-tools">Support tickets</Link><StaffLink/><button onClick={signOut}><LogOut size={15}/> Sign out</button></div>}</div><button className="icon-button cart-button" onClick={openCart} aria-label={'Open cart, '+cartCount+' items'}><ShoppingBag size={19}/>{cartCount>0&&<i>{cartCount}</i>}</button><button className="icon-button mobile-menu" onClick={()=>setMenu(!menu)} aria-label="Toggle navigation"><Menu size={20}/></button></div></div></header>
}
function PageHeading({tag,title,description}:{tag:string;title:string;description:string}) {
  return <div className={'page-heading'+(tag==='LEGAL'?' legal-heading':'')}><div className="eyebrow"><span className="eyeline"/>{tag}</div><h1>{title}</h1><p>{description}</p></div>
}
function ProductCard({product}:{product:Product}) {
  return <div className="product-wrap"><Link to={'/products/'+product.slug} className="product-card"><div className="product-art"><span className="chip">{product.category}</span><img src="/nexora-logo.png" alt=""/></div><div className="product-info"><h3>{product.name}</h3><p>{product.description}</p><div className="product-price"><strong>{money(product.price_cents)}</strong><span>View product <ArrowRight size={15}/></span></div></div></Link><FavoriteButton id={product.id}/></div>
}
function Wishlist({products}:{products:Product[]}) {
  const {favorites}=useFeatures()
  const saved=products.filter(p=>favorites.includes(p.id))
  return <><PageHeading tag="YOUR COLLECTION" title="Wishlist" description="Your saved products, available across devices."/><section className="section">{saved.length?<div className="product-grid">{saved.map(p=><ProductCard key={p.id} product={p}/>)}</div>:<Empty icon={Package} title="Your wishlist is empty" text="Tap the heart on a product to save it here."/>}<Link className="text-link" to="/products">Browse products <ArrowRight size={16}/></Link></section></>
}
function FeatureWarning() {
  const {error}=useFeatures()
  return error?<div className="feature-warning" role="alert">{error}</div>:null
}
function PurchaseActivity() {
  const [activity,setActivity]=useState<string[]>([])
  useEffect(()=>{
    if(!supabase)return
    let live=true
    async function refresh(){
      const {data}=await supabase!.from('purchase_activity').select('product_name').order('created_at',{ascending:false}).limit(4)
      if(live)setActivity((data||[]).map(x=>x.product_name))
    }
    void refresh();const timer=setInterval(refresh,60000)
    return()=>{live=false;clearInterval(timer)}
  },[])
  const [index,setIndex]=useState(0)
  useEffect(()=>{if(activity.length<2)return;const timer=setInterval(()=>setIndex(i=>(i+1)%activity.length),6000);return()=>clearInterval(timer)},[activity.length])
  if(!activity.length)return null
  return <div className="purchase-activity"><Activity size={16}/> Recently purchased · {activity[index%activity.length]}</div>
}
function Home({products}:{products:Product[]}) {
  return <><section className="store-hero"><div><div className="eyebrow"><span className="eyeline"/> DIGITAL STOREFRONT</div><h1>Built for your<br/><span>next project.</span></h1><p>Explore the latest digital products from Nexora Labs.</p><PurchaseActivity/><Link className="primary-link" to="/products">Explore products <ArrowRight size={17}/></Link></div><div className="store-hero-art"><img src="/nexora-logo.png" alt="Nexora Labs official logo"/></div></section><section className="section"><div className="section-title"><div><div className="eyebrow">CATALOG</div><h2>Featured products</h2></div><Link className="text-link" to="/products">View catalog <ArrowRight size={16}/></Link></div><div className="product-grid">{products.slice(0,3).map(p=><ProductCard key={p.id} product={p}/>)}</div>{!products.length&&<Empty icon={Package} title="No products available" text="The catalog will appear here when products are published."/>}</section></>
}
function Empty({icon:Icon,title,text}:{icon:typeof Package;title:string;text:string}) {
  return <div className="empty"><Icon size={32}/><h3>{title}</h3><p>{text}</p></div>
}
function Catalog({products}:{products:Product[]}) {
  const [query,setQuery]=useState(''),[sort,setSort]=useState('featured'),[category,setCategory]=useState('All')
  const categories=['All',...new Set(products.map(p=>p.category))]
  const filtered=products.filter(p=>(category==='All'||p.category===category)&&[p.name,p.description,p.category,...(p.features||[])].join(' ').toLowerCase().includes(query.toLowerCase())).sort((a,b)=>sort==='low'?a.price_cents-b.price_cents:sort==='high'?b.price_cents-a.price_cents:0)
  return <><PageHeading tag="CATALOG" title="Explore products" description="Browse the Nexora Labs digital collection."/><section className="section"><div className="filter-panel"><div className="filter-row"><label className="search-field"><Search size={18}/><input placeholder="Search products..." value={query} onChange={e=>setQuery(e.target.value)}/></label><select aria-label="Sort products" value={sort} onChange={e=>setSort(e.target.value)}><option value="featured">Featured</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option></select></div><div className="chips">{categories.map(c=><button className={category===c?'selected':''} key={c} onClick={()=>setCategory(c)}>{c}</button>)}</div></div><p className="count">{filtered.length} products</p><div className="product-grid">{filtered.map(p=><ProductCard key={p.id} product={p}/>)}</div>{!filtered.length&&<Empty icon={Search} title="No matching products" text="Try a different search or category."/>}</section></>
}
function ProductDetail({products,add}:{products:Product[];add:(id:string,q:number)=>void}) {
  const slug=useLocation().pathname.split('/').pop()
  const p=products.find(p=>p.slug===slug)
  const [quantity,setQuantity]=useState(1)
  if(!p)return <Empty icon={Package} title="Product not found" text="This product may no longer be available."/>
  return <section className="section"><Link className="text-link" to="/products"><ArrowLeft size={16}/> All products</Link><div className="detail"><div className="detail-art"><img src="/nexora-logo.png" alt="Nexora product artwork"/></div><div><div className="eyebrow">{p.category}</div><h1>{p.name}</h1><p>{p.description}</p><p>{p.details}</p><div className="detail-actions"><FavoriteButton id={p.id}/><WatchButton id={p.id}/></div><h3>Key features</h3><ul>{(p.features||[]).map(f=><li key={f}>{f}</li>)}</ul><div className="purchase-panel"><strong>{money(p.price_cents*quantity)}</strong><div className="quantity"><button onClick={()=>setQuantity(q=>Math.max(1,q-1))}>−</button>{quantity}<button onClick={()=>setQuantity(q=>Math.min(10,q+1))}>+</button></div><button className="primary-link" disabled={p.is_demo} onClick={()=>add(p.id,quantity)}><ShoppingBag size={17}/> {p.is_demo?'Sample product':'Add to cart'}</button></div></div></div>{p.preview_video_url?.startsWith("https://")&&<div className="video-preview"><h2>Product preview</h2><video controls preload="metadata" src={p.preview_video_url}/></div>}</section>
}
function Cart({items,products,update,close}:{items:CartItem[];products:Product[];update:(id:string,q:number)=>void;close:()=>void}) {
  const [busy,setBusy]=useState(false),[error,setError]=useState('')
  const [code,setCode]=useState(''),[points,setPoints]=useState('0')
  const rows=items.flatMap(i=>{const p=products.find(p=>p.id===i.id);return p?[{...i,p}]:[]})
  const total=rows.reduce((s,r)=>s+r.p.price_cents*r.quantity,0)
  async function checkout(){setBusy(true);setError('');try {const data=await invoke<{url:string}>('create-checkout',{code:code.trim().toUpperCase(),points:Number(points),items:rows.map(({id,quantity})=>({id,quantity}))});if(!data.url)throw new Error('Checkout URL missing');const url=new URL(data.url);if(url.protocol!=='https:'||url.hostname!=='checkout.stripe.com')throw new Error('Invalid checkout URL');window.location.assign(url.href)}catch(e){setError(String(e instanceof Error?e.message:e));setBusy(false)}}
  useEffect(()=>{const handler=(e:KeyboardEvent)=>{if(e.key==='Escape')close()};window.addEventListener('keydown',handler);return()=>window.removeEventListener('keydown',handler)},[close])
  return <div className="overlay" onClick={close}><aside className="drawer" role="dialog" aria-modal="true" aria-label="Shopping cart" onClick={e=>e.stopPropagation()}><div className="section-title"><h2>Your cart</h2><button className="icon-button" onClick={close} aria-label="Close cart"><X size={20}/></button></div>{rows.length===0?<Empty icon={ShoppingBag} title="Your cart is empty" text="Add a product from the catalog to get started."/>:rows.map(({id,quantity,p})=><div className="cart-row" key={id}><div><strong>{p.name}</strong><p>{money(p.price_cents)}</p></div><div className="quantity"><button onClick={()=>update(id,quantity-1)}>−</button>{quantity}<button onClick={()=>update(id,Math.min(10,quantity+1))}>+</button></div></div>)}<label className="discount-field">Discount code<input value={code} onChange={e=>setCode(e.target.value)} placeholder="Enter code" maxLength={40}/><small>Codes are verified when you continue to checkout.</small></label><label className="discount-field">Loyalty points<input type="number" min="0" step="100" value={points} onChange={e=>setPoints(e.target.value)}/><small>100 points = $1. Up to 50% of the discounted subtotal. Final total is calculated at checkout.</small></label><div className="cart-total"><span>Catalog subtotal</span><strong>{money(total)}</strong></div>{error&&<p role="alert" className="error-box">{error}</p>}<button className="primary-link" disabled={!rows.length||busy} onClick={checkout}>{busy?'Opening checkout…':'Continue to Stripe'} <ArrowRight size={17}/></button></aside></div>
}
function Account({session}:{session:Session}) {
  const [orders,setOrders]=useState<Order[]>([]),[error,setError]=useState(''),[loading,setLoading]=useState(true)
  useEffect(()=>{if(!supabase)return;let live=true;supabase.from('orders').select('id,created_at,total_cents,status,items').order('created_at',{ascending:false}).then(({data,error})=>{if(live){setOrders((data||[]) as Order[]);setError(error?.message||'');setLoading(false)}});return()=>{live=false}},[])
  return <><PageHeading tag="ACCOUNT" title="Your library" description={'Signed in as '+(session.user.user_metadata?.full_name||session.user.user_metadata?.name||'Discord member')}/><section className="section narrow"><FeatureAccount/><h2>Order history</h2>{loading?<p>Loading orders…</p>:error?<p role="alert">{error}</p>:!orders.length?<Empty icon={Package} title="No orders yet" text="Your completed purchases will appear here."/>:orders.map(o=><div className="list-card" key={o.id}><strong>{o.items.map(i=>i.name+' × '+i.quantity).join(', ')}</strong><p>{new Date(o.created_at).toLocaleDateString()} · {o.status} · {money(o.total_cents)}</p><small>Order ID: {o.id}</small></div>)}<p className="muted">Delivery is handled through your Discord account after payment confirmation.</p></section></>
}
function Status() {
  const [state,setState]=useState('Checking'),[checked,setChecked]=useState('')
  useEffect(()=>{let live=true;async function check(){try{if(!supabase)throw Error();const {error}=await supabase.from('products').select('id').limit(1);if(error)throw error;if(live)setState('Operational')}catch{if(live)setState('Unavailable')}if(live)setChecked(new Date().toLocaleTimeString())}check();const timer=setInterval(check,30000);return()=>{live=false;clearInterval(timer)}},[])
  return <><PageHeading tag="SYSTEM STATUS" title="Service status" description="Live connectivity for the storefront database."/><section className="section narrow"><div className="list-card status-card"><Activity size={24}/><div><h3>Catalog database</h3><p>Last checked {checked||'now'}</p></div><span className="chip">{state}</span></div></section></>
}
const posts=[{slug:'welcome',title:'Welcome to Nexora Labs',summary:'A new home for our digital product catalog.',body:'Nexora Labs is the home of our digital products. Browse the catalog to see what is available, and visit your account to keep track of your orders.'}]
function Blog() {
  const slug=useLocation().pathname.split('/')[2], post=posts.find(p=>p.slug===slug)
  return <><PageHeading tag="JOURNAL" title={post?post.title:'Nexora updates'} description={post?post.summary:'Product news and updates from the studio.'}/><section className="section narrow">{post?<><Link className="text-link" to="/blog"><ArrowLeft size={16}/> All posts</Link><p>{post.body}</p></>:posts.map(p=><Link className="list-card" key={p.slug} to={'/blog/'+p.slug}><BookOpen size={20}/><h3>{p.title}</h3><p>{p.summary}</p><span className="text-link">Read post <ArrowRight size={15}/></span></Link>)}</section></>
}
function Reviews() {
  const [reviews,setReviews]=useState<{rating:number;body:string;created_at:string}[]>([]),[error,setError]=useState('')
  const [rating,setRating]=useState(5),[body,setBody]=useState(''),[notice,setNotice]=useState('')
  const load=useCallback(()=>{supabase?.from('reviews').select('rating,body,created_at').order('created_at',{ascending:false}).then(({data,error})=>{if(error)setError(error.message);else setReviews(data||[])})},[])
  useEffect(load,[load])
  async function submit(e:React.FormEvent) {
    e.preventDefault();setError('');setNotice('')
    if(!supabase)return
    const {data:{user}}=await supabase.auth.getUser()
    if(!user){setError('Please sign in again.');return}
    const {error}=await supabase.from('reviews').insert({user_id:user.id,rating,body:body.trim()})
    if(error){setError('Review could not be submitted. Only verified purchasers can leave reviews.');return}
    setBody('');setNotice('Your review was submitted.');load()
  }
  return <><PageHeading tag="CUSTOMER REVIEWS" title="Customer reviews" description="Feedback from verified purchasers."/><section className="section narrow">{error&&<p role="alert" className="error-box">{error}</p>}{!reviews.length?<Empty icon={Star} title="No reviews yet" text="Verified customer feedback will appear here."/>:reviews.map((r,i)=><div className="list-card" key={i}><div className="text-link">{'★'.repeat(r.rating)}</div><p>{r.body}</p></div>)}<form className="list-card" onSubmit={submit}><h3>Write a review</h3><p>Available to verified purchasers.</p><label>Rating <select value={rating} onChange={e=>setRating(Number(e.target.value))}>{[5,4,3,2,1].map(n=><option key={n} value={n}>{n} stars</option>)}</select></label><textarea className="review-input" required minLength={10} maxLength={2000} placeholder="Share your experience" value={body} onChange={e=>setBody(e.target.value)}/><button className="primary-link">Submit review</button>{notice&&<p role="status">{notice}</p>}</form></section></>
}
const legalTitles:Record<string,string>={terms:'Terms of Service',privacy:'Privacy Policy',refunds:'No-Refund Policy'}
const legal:Record<string,[string,string][]>={
 terms:[['Agreement','By signing in or purchasing from Nexora Labs, you agree to these terms. If you do not agree, please discontinue use.'],['Eligibility and accounts','You must meet Discord’s minimum age requirements and have permission from a parent or guardian if required by law. Keep your Discord account secure and provide accurate information.'],['Digital products and licences','Each purchase grants a non-exclusive, non-transferable licence for your own use unless the product page states otherwise. Do not redistribute, resell, or share licensed files without written permission.'],['Payments and delivery','Prices are shown in USD. Stripe processes payments. Digital delivery follows payment confirmation and may require a working Discord account. Contact support if delivery fails.'],['Acceptable use','Do not misuse the service, interfere with its operation, or use products unlawfully. Access may be suspended for violations.'],['Liability and consumer rights','To the extent permitted by law, the service is provided as available. Nothing in these terms limits rights or remedies that cannot legally be excluded.'],['Changes and contact','We may update these terms and will publish changes here. Contact Nexora Labs through the support channel provided with your purchase for questions.']],
 privacy:[['Information collected','We use your Discord account identifier and profile information to authenticate you. We store order records and payment references. We also record page categories and a random browser-tab session identifier for storefront analytics. Signed-in account activity records a last-seen time. Stripe handles payment card details.'],['How information is used','We use this information to operate accounts, process orders, deliver products, prevent fraud, and respond to support requests.'],['Service providers','Discord, Supabase, and Stripe process information as needed to provide their respective services. Their own privacy policies also apply.'],['Retention and security','We retain information as needed for account operation, legal obligations, and resolving disputes. Access controls protect stored records.'],['Your choices','Depending on your location, you may have rights to access, correct, or delete personal information. Contact Nexora Labs through the support channel provided with your purchase.'],['Updates','Changes to this policy will be published on this page.']],
 refunds:[['Digital sales','Digital products are generally final sale once delivered or access has been provided, to the extent permitted by applicable law.'],['Problems with an order','If you are charged twice, receive an incorrect item, or cannot access a purchased product, contact support with your order reference so we can investigate.'],['Legal rights','This policy does not override mandatory consumer rights, including any applicable cancellation or refund rights. Where required, we will provide the remedies prescribed by law.']]
}
function Legal() {
  const key=useLocation().pathname.split('/')[2]||'terms'
  if(!legal[key])return <Navigate to="/legal/terms" replace/>
  return <><PageHeading tag="LEGAL" title={legalTitles[key]} description="Policies for using the Nexora Labs storefront."/><section className="section narrow legal"><div className="chips">{Object.entries(legalTitles).map(([k,v])=><Link className={key===k?'selected':''} key={k} to={'/legal/'+k}>{v}</Link>)}</div><p className="muted">Effective 21 December 2026</p>{legal[key].map(([title,body],i)=><article key={title}><h3><small>{String(i+1).padStart(2,'0')}</small> {title}</h3><p>{body}</p></article>)}</section></>
}
export default function App() {
  const [session,setSession]=useState<Session|null>(null),[progress,setProgress]=useState(0),[ready,setReady]=useState(false),[error,setError]=useState(''),[products,setProducts]=useState<Product[]>([]),[cartOpen,setCartOpen]=useState(false)
  const [cart,setCart]=useState<CartItem[]>(()=>{try{const v=JSON.parse(localStorage.getItem('nexora-cart')||'[]');return Array.isArray(v)?v.filter(i=>typeof i.id==='string'&&Number.isInteger(i.quantity)&&i.quantity>0&&i.quantity<=10):[]}catch{return []}})
  const loc=useLocation(),navigate=useNavigate()
  useEffect(()=>{
    let live=true
    async function init(){setProgress(15);await Promise.all([document.fonts.ready,new Promise<void>(resolve=>{const img=new Image();img.onload=img.onerror=()=>resolve();img.src='/nexora-logo.png'})]);if(!live)return;setProgress(65)
      if(supabase){const {data,error}=await supabase.auth.getSession();if(!live)return;if(error)setError(error.message);setSession(data.session)}
      if(live){setProgress(100);setReady(true)}}
    init().catch(()=>{if(live){setReady(true);setError('Unable to initialize sign-in. Please reload.')}})
    const sub=supabase?.auth.onAuthStateChange((_event,s)=>{if(live){setSession(s);if(s)setError('')}})
    return()=>{live=false;sub?.data.subscription.unsubscribe()}
  },[])
  const validSession=session && session.user.app_metadata?.provider==='discord' ? session : null
  useStoreTraffic(ready,validSession?.user.id)
  useEffect(()=>{if(!validSession||!supabase){setProducts([]);return}let live=true;supabase.from('products').select('*').eq('active',true).order('created_at').then(({data,error})=>{if(!live)return;if(error)setError('Catalog could not be loaded: '+error.message);else setProducts((data||[]) as Product[])});return()=>{live=false}},[validSession?.user.id])
  useEffect(()=>{localStorage.setItem('nexora-cart',JSON.stringify(cart))},[cart])
  useEffect(()=>{window.scrollTo(0,0)},[loc.pathname])
  async function login(){if(!supabase){setError('Discord sign-in is awaiting Supabase configuration. Add your project URL and publishable key to .env.local.');return}setError('');const {error}=await supabase.auth.signInWithOAuth({provider:'discord',options:{redirectTo:window.location.origin+'/'}});if(error)setError(error.message)}
  async function signOut(){await supabase?.auth.signOut();setSession(null);setCartOpen(false);navigate('/')}
  function update(id:string,q:number){setCart(c=>q<=0?c.filter(i=>i.id!==id):c.some(i=>i.id===id)?c.map(i=>i.id===id?{...i,quantity:Math.min(q,10)}:i):[...c,{id,quantity:Math.min(q,10)}])}
  function add(id:string,q:number){setCart(c=>c.some(i=>i.id===id)?c.map(i=>i.id===id?{...i,quantity:Math.min(10,i.quantity+q)}:i):[...c,{id,quantity:q}]);setCartOpen(true)}
  const closeCart=useCallback(()=>setCartOpen(false),[])
  if(!ready)return <Loader progress={progress}/>
  const isLegal=loc.pathname.startsWith('/legal/')
  if(!validSession)return <div className="app-shell">{isLegal?<><header className="access-header"><div className="header-inner"><Brand/><Link className="text-link" to="/">Store access</Link></div></header><main><Legal/></main><Footer/></>:<Access onLogin={login} error={error}/>}</div>
  return <div className="app-shell"><FeatureWarning/><Onboarding/><StoreHeader session={validSession} cartCount={cart.reduce((s,i)=>s+i.quantity,0)} openCart={()=>setCartOpen(true)} signOut={signOut}/><main className="store-main">{error&&<div className="error-box">{error}</div>}<Routes>
    <Route path="/customer-tools" element={<section className="section support-page"><CustomerTools/></section>}/><Route path="/admin" element={<StoreAdmin/>}/><Route path="/wishlist" element={<Wishlist products={products}/>}/><Route path="/" element={<Home products={products}/>}/><Route path="/products" element={<Catalog products={products}/>}/><Route path="/products/:slug" element={<ProductDetail products={products} add={add}/>}/><Route path="/account" element={<Profile session={validSession}/>}/><Route path="/orders" element={<Account session={validSession}/>}/><Route path="/tip-jar" element={<TipJarPage/>}/><Route path="/reviews" element={<Reviews/>}/><Route path="/status" element={<SystemStatus/>}/><Route path="/blog/*" element={<Blog/>}/><Route path="/legal/:page" element={<Legal/>}/><Route path="/tip/success" element={<PageHeading tag="TIP JAR" title="Thank you for your support" description="Your tip is confirmed once Stripe completes payment."/>}/><Route path="/checkout/success" element={<><PageHeading tag="CHECKOUT" title="Payment submitted" description="Your order will appear in your library after Stripe confirms payment."/><div className="section"><Link className="primary-link" to="/account">View your library <ArrowRight size={16}/></Link></div></>}/><Route path="*" element={<Navigate to="/" replace/>}/>
  </Routes></main><Footer/>{cartOpen&&<Cart items={cart} products={products} update={update} close={closeCart}/>}</div>
}
