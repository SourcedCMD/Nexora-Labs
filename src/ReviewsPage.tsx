import React, { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, MessageSquareText, Star } from 'lucide-react'
import { supabase } from './lib'
import './reviews.css'

type Review={id:string;rating:number;body:string;created_at:string}
const ratings=[5,4,3,2,1]
function Stars({value}:{value:number}) {
 return <span className="review-stars" aria-label={value+' out of 5 stars'}>{ratings.map((_,i)=><Star key={i} size={16} fill={i<Math.round(value)?'currentColor':'none'}/>)}</span>
}
export function ReviewsPage() {
 const [reviews,setReviews]=useState<Review[]>([]),[loading,setLoading]=useState(true)
 const [error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false)
 const [rating,setRating]=useState(5),[body,setBody]=useState(''),[filter,setFilter]=useState(0)
 const [sort,setSort]=useState('recent'),[eligible,setEligible]=useState<boolean|null>(null)
 async function load(){
  if(!supabase){setError('Reviews are temporarily unavailable.');setLoading(false);return}
  const {data,error}=await supabase.from('reviews').select('id,rating,body,created_at').order('created_at',{ascending:false}).limit(500)
  if(error)setError('Unable to load reviews. Please try again.')
  else setReviews(data||[])
  setLoading(false)
 }
 useEffect(()=>{
  void load()
  if(!supabase)return
  const client=supabase
  void (async()=>{
   const {data:{user}}=await client.auth.getUser()
   if(!user){setEligible(false);return}
   const {data,error}=await client.from('orders').select('id').eq('user_id',user.id).in('status',['paid','delivered']).limit(1)
   setEligible(!error&&!!data?.length)
  })()
 },[])
 const average=reviews.length?reviews.reduce((sum,r)=>sum+r.rating,0)/reviews.length:0
 const counts=ratings.map(n=>reviews.filter(r=>r.rating===n).length)
 const visible=useMemo(()=>reviews.filter(r=>!filter||r.rating===filter).sort((a,b)=>
  sort==='highest'?b.rating-a.rating:sort==='lowest'?a.rating-b.rating:Date.parse(b.created_at)-Date.parse(a.created_at)),[reviews,filter,sort])
 async function submit(e:React.FormEvent){
  e.preventDefault()
  if(!supabase||busy)return
  setBusy(true);setError('');setNotice('')
  try{
   const {data:{user}}=await supabase.auth.getUser()
   if(!user){setError('Please sign in again.');return}
   const {error}=await supabase.from('reviews').insert({user_id:user.id,rating,body:body.trim()})
   if(error){setError('Review could not be submitted. Only verified purchasers can leave reviews.');return}
   setBody('');setNotice('Your review has been published.');await load()
  }catch{setError('Review could not be submitted. Please try again.')}finally{setBusy(false)}
 }
 return <>
  <div className="page-heading"><div className="eyebrow"><span className="eyeline"/> CUSTOMER REVIEWS</div><h1>Customer reviews</h1><p>Discover feedback from verified Nexora Labs purchasers.</p></div>
  <section className="section reviews-layout">
   <div className="reviews-summary">
    <div className="review-score"><span className="review-icon"><MessageSquareText size={23}/></span><strong>{reviews.length?average.toFixed(1):'—'}<small> / 5</small></strong><Stars value={average}/><p>{reviews.length} verified {reviews.length===1?'review':'reviews'}</p></div>
    <div className="review-breakdown">{ratings.map((n,i)=><button key={n} className={filter===n?'selected':''} onClick={()=>setFilter(filter===n?0:n)} aria-pressed={filter===n}>
     <span>{n} <Star size={13} fill="currentColor"/></span><i><b style={{width:(reviews.length?counts[i]/reviews.length*100:0)+'%'}}/></i><small>{counts[i]}</small>
    </button>)}</div>
   </div>
   {error&&<p className="error-box" role="alert">{error}</p>}
   <div className="reviews-columns">
    <div><div className="review-toolbar"><h2>Recent feedback</h2><select aria-label="Sort reviews" value={sort} onChange={e=>setSort(e.target.value)}>
     <option value="recent">Most recent</option><option value="highest">Highest rated</option><option value="lowest">Lowest rated</option>
    </select></div>
    {filter>0&&<button className="review-filter" onClick={()=>setFilter(0)}>Showing {filter} stars · Clear filter</button>}
    {loading?<p role="status">Loading reviews…</p>:!visible.length?<div className="review-empty"><MessageSquareText size={28}/><h3>{filter?'No matching reviews':'No reviews yet'}</h3><p>{filter?'Try another rating.':'Verified customer feedback will appear here.'}</p></div>:
     visible.map(r=><article className="review-entry" key={r.id}><div className="review-entry-top"><Stars value={r.rating}/><span><CheckCircle2 size={14}/> Verified purchaser</span></div><p>{r.body}</p><time dateTime={r.created_at}>{new Date(r.created_at).toLocaleDateString()}</time></article>)}
    </div>
    <form className="review-form" onSubmit={submit}><span className="review-icon"><Star size={20}/></span><h2>Write a review</h2><p>Share your experience with the community.</p>
     {eligible===false?<p className="review-note">A completed purchase is required to submit a review.</p>:eligible===null?<p>Checking purchase eligibility…</p>:<>
      <fieldset><legend>Your rating</legend><div className="review-rating">{[1,2,3,4,5].map(n=><label key={n}><input type="radio" name="rating" checked={rating===n} onChange={()=>setRating(n)}/><Star size={22} fill={n<=rating?'currentColor':'none'}/><span className="sr-only">{n} stars</span></label>)}</div></fieldset>
      <label htmlFor="review-body">Your experience</label><textarea id="review-body" required minLength={10} maxLength={2000} placeholder="What worked well? What could improve?" value={body} onChange={e=>setBody(e.target.value)}/>
      <small>{body.length}/2000</small><button className="primary-link" disabled={busy}>{busy?'Submitting…':'Submit review'}</button>
     </>}
     {notice&&<p role="status">{notice}</p>}
    </form>
   </div>
  </section>
 </>
}
