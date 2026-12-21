export const usd = cents => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100)
export const date = value => new Date(value).toISOString().slice(0,10)
export const safe = value => String(value).replace(/[`*_~|<>]/g,'').slice(0,100)
