function conversation(){
 const article=document.querySelector('article')
 article.innerHTML=`<div class="chat"><div class="stage" aria-label="Sol" role="img"><div class="signal" data-state="rest"><div class="sun"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" role="img" aria-label="Sol"><g stroke="#101344" stroke-linejoin="round" fill="#101344"><path id="rays" fill="#FFD514" stroke-width="7" d="M89 17Q100 33 111 17C124 -2 138 5 137 25Q136 41 152 36C176 28 183 42 170 58Q159 72 177 75C200 78 200 94 182 102Q166 110 180 122C197 138 188 150 168 148Q151 146 157 164C163 185 148 191 132 178Q119 167 112 184C103 203 88 199 84 180Q80 162 66 173C48 187 35 178 40 157Q44 141 26 142C3 143 0 128 17 115Q30 104 13 96C-5 87 2 71 22 71Q41 71 31 55C18 35 30 23 50 33Q66 41 65 23C63 3 78 0 89 17Z"/><g id="face" transform="rotate(-20 100 100)"><defs><clipPath id="sockets"><path d="M60 80Q80 78 100 80C100 111 60 111 60 80ZM100 80Q120 78 140 80C140 111 100 111 100 80Z"/></clipPath></defs><g id="eyes" stroke-width="4.5"><path fill="white" d="M60 80Q80 78 100 80C100 111 60 111 60 80ZM100 80Q120 78 140 80C140 111 100 111 100 80Z"/><g clip-path="url(#sockets)"><path id="pupils" stroke="none" d="M80 80H99Q99 94 92 99Q80 98 80 80M120 80H139Q139 94 132 99Q120 98 120 80"/></g></g><g id="smile" transform="translate(-1 2) scale(.94)"><path stroke-width="5" d="M76 114Q99 120 124 114C118 149 83 149 76 114Z"/><path fill="#F23824" stroke="none" d="M82 121Q98 118 110 134Q94 144 82 121Z"/></g></g></g></svg><span class="thought" aria-hidden="true"><i></i><i></i><i></i></span></div></div></div>
 <div class="thread" role="log" aria-label="Conversation with Sol" tabindex="0"></div><div class="controls"><div class="privacy"><img src="icons/lock.svg" alt="">Only you</div><div class="choices"></div>
 <form><input autocomplete="off" maxlength="100" aria-label="Reply to Sol" placeholder="Try ₦10,000 or 10k"><button aria-label="Send reply" class="send"><img src="icons/send.svg" alt=""></button></form></div></div>`
 const log=article.querySelector('.thread'),choices=article.querySelector('.choices'),form=article.querySelector('form'),input=form.querySelector('input'),signal=article.querySelector('.signal')
 function say(msg,own=false){
 const p=document.createElement('p');p.textContent=msg;if(own)p.className='mine';log.append(p);log.scrollTop=log.scrollHeight
 }
 const motion = matchMedia('(prefers-reduced-motion: reduce)')
 let timer, pending = false
 function react(state){
  clearTimeout(timer)
  signal.dataset.state=state
  if(state==='reply'||state==='confirmed'){
   timer=setTimeout(()=>signal.dataset.state='rest',state==='confirmed'?1050:1250)
  }
 }
 input.addEventListener('input',()=>{
  signal.style.setProperty('--gaze',Math.min(0,-12+input.value.length*1.5)+'px')
  react(input.value?'typing':'rest')
 })
 input.addEventListener('blur',()=>{if(signal.dataset.state==='typing')react('rest')})

 // Only the scripted preview simulates latency. Never delay real provider results.
 function respond(next, state='reply'){
  if(pending)return
  pending=true
  const hadFocus=article.contains(document.activeElement)
  const controls=article.querySelector('.controls')
  controls.style.minHeight=controls.offsetHeight+'px'
  choices.replaceChildren()
  form.style.display='none'
  log.setAttribute('aria-busy','true')
  log.scrollTop=log.scrollHeight
  react('thinking')
  setTimeout(()=>{
   if(!signal.isConnected)return
   pending=false
   react(state)
   controls.style.minHeight=''
   next()
   log.setAttribute('aria-busy','false')
   log.scrollTop=log.scrollHeight
   if(hadFocus && document.activeElement===document.body)choices.querySelector('button')?.focus({preventScroll:true})
  },motion.matches?0:state==='confirmed'?360:1120)
 }
 function options(items){
  choices.replaceChildren()
  for(const [label,action,primary] of items){
   const b=document.createElement('button')
   b.textContent=label
   if(primary)b.className='cta'
   b.onclick=action
   choices.append(b)
  }
  log.scrollTop=log.scrollHeight
 }
 function ask(error=false){
  form.style.display='flex'
  input.value=''
  say(error?'For this demo, type one amount like 10k, or pick an option below.':'How much would you like to spend on Saturday, including your ride home?')
  options([['₦5,000',()=>amount('₦5,000')],['₦10,000',()=>amount('₦10,000')],['I’m flexible',()=>review('I’m flexible','Flexible budget')]])
 }
 function amount(value){
  if(pending)return
  say(value,true)
  const n=Number(value.replace(/[₦, ]/g,'').replace(/k$/i,''))*(/k$/i.test(value)?1000:1)
  respond(()=>{
   if(!/^₦? *(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?k?$/i.test(value)||!Number.isSafeInteger(n)||n>999999999)return ask(true)
   const label='₦'+n.toLocaleString('en-US')
   say('Is '+label+' the most you want to spend, or is it a rough idea?')
   options([['That’s my max',()=>review('That’s my max',label+' maximum, including travel')],['Rough idea',()=>review('Rough idea','Around '+label+', including travel')],['Change amount',edit]])
  })
 }
 function edit(){react('reply');ask()}
 function review(answer,budget){
  say(answer,true)
  respond(()=>{
   say('Saturday, 2–6 pm. '+budget+'. Have I got that right?')
   options([['Yes, that’s right',()=>{
    say('Yes, that’s right',true)
    respond(()=>{
     say('Got it. You can change your answer here anytime.')
     options([['Edit budget',edit],['Preview Best Match',()=>go(2)]])
    },'confirmed')
   },true],['Edit budget',edit]])
  })
 }
 form.onsubmit=e=>{e.preventDefault();if(input.value.trim())amount(input.value.trim())}
 log.innerHTML='<div class=day>Saturday in Lagos</div>'
 say('When are you free on Saturday?')
 say('Anytime between 2 and 6 pm.',true)
 respond(ask)
}
