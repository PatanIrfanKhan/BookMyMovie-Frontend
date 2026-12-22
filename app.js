
const API_BASE = (window && window.__API_BASE__) || (location.protocol.startsWith('file') ? 'http://localhost:8080/BookMyMovie' : undefined) || 'http://localhost:8080/BookMyMovie';
const PRICE_PER_SEAT = 200;

// helper for fetch with JSON and Authorization header
async function apiFetch(path, opts = {}) {
  const headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
  const token = localStorage.getItem('token');
  const isPublicAuthRequest = path.startsWith('/public/');
  if (token && !isPublicAuthRequest) headers['Authorization'] = 'Bearer ' + token;
  const url = API_BASE + path;
  const res = await fetch(url, Object.assign({}, opts, { headers }));
  // console.log(res);
  const text = await res.text();
  let data = text ? JSON.parse(text) : null;
  if (res.ok==false) {
    console.log(res);
    console.log(res.status);
    const err = new Error(data && data.message ? data.message : ('HTTP ' + res.status));
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

// UI helpers
const views = [...document.querySelectorAll('.view')];
function showView(id) {
  views.forEach(v => v.id === id ? v.classList.add('active') : v.classList.remove('active'));
  window.scrollTo(0,0);
}
function setLoggedIn(isLogged) {
  document.getElementById('btn-login').classList.toggle('hidden', isLogged);
  document.getElementById('btn-logout').classList.toggle('hidden', !isLogged);
}

// nav handlers
document.getElementById('nav-home').onclick = () => showView('view-home');
document.getElementById('nav-movies').onclick = () => {
  const loc = localStorage.getItem('location');
  if (!loc) return alert('Please select location first');
  loadMovies(loc);
  showView('view-movies');
};
document.getElementById('nav-bookings').onclick = () => { loadMyBookings(); showView('view-bookings'); };
document.getElementById('start-browse').onclick = () => { showView('view-login'); };

document.getElementById('btn-login').onclick = () => showView('view-login');
document.getElementById('btn-logout').onclick = () => { localStorage.removeItem('token'); setLoggedIn(false); alert('Logged out'); showView('view-home'); };

// login
const googleLoginButton = document.getElementById('google-login');
googleLoginButton.addEventListener('click', () => {
  const error = document.getElementById('google-login-error');
  error.textContent = '';
  const popup = window.open(API_BASE + '/GoogleAuth/login', 'bookmymovie-google-login', 'popup,width=520,height=680');
  if (!popup) {
    error.textContent = 'Allow pop-ups to continue with Google.';
    return;
  }
  const backendOrigin = new URL(API_BASE).origin;
  const onGoogleAuthMessage = async (event) => {
    if (event.origin !== backendOrigin || event.source !== popup) return;
    if (!event.data || !event.data.type || !event.data.type.startsWith('BOOKMYMOVIE_GOOGLE_AUTH_')) return;
    window.removeEventListener('message', onGoogleAuthMessage);
    if (event.data.type === 'BOOKMYMOVIE_GOOGLE_AUTH_ERROR') {
      error.textContent = event.data.message || 'Google sign-in failed. Please try again.';
      return;
    }
    localStorage.setItem('token', event.data.token);
    setLoggedIn(true);
    await loadLocationOptions();
    showView('view-locations');
  };
  window.addEventListener('message', onGoogleAuthMessage);
});
const loginForm = document.getElementById('login-form');
loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const u = document.getElementById('login-username').value.trim();
  const p = document.getElementById('login-password').value;
  document.getElementById('login-error').textContent = '';
  try {
    const data = await apiFetch('/public/login', { method: 'POST', body: JSON.stringify({ username: u, password: p }) });
    if (data) {
      localStorage.setItem('token', data.token);
      setLoggedIn(true);
      await loadLocationOptions();
      showView('view-locations');
    } else {
      throw new Error('No token received');
    }
  } catch (err) {
    console.error(err.status);
    if (err.status === 404 || /User Not Found |no user/i.test(err.message)) {
      document.getElementById('login-error').textContent = "User Not Found! Please Signup.";
      // openRegisterModal(u);
    } 
      
    
    // if (err.status === 404 || /User Not Found |no user/i.test(err.message)) {
    //   openRegisterModal(u);
    // } else {
    //   document.getElementById('login-error').textContent = err.message || 'Login failed';
    // }
  }
});

// register modal
const regModal = document.getElementById('register-modal');
document.getElementById('open-register').onclick = () => openRegisterModal();
document.getElementById('reg-cancel').onclick = () => closeRegisterModal(false);

function openRegisterModal(prefill='') {
  regModal.classList.add('show');
  document.getElementById('reg-username').value = prefill || '';
}
function closeRegisterModal(success) {
  regModal.classList.remove('show');
  document.getElementById('reg-error').textContent = '';
  // if (success) {
  //   setLoggedIn(true);
  //   showView('view-locations');
  // } else {
  //   showView('view-login');
  // }
  if (success) {
    setLoggedIn(true);
    showView('view-login');
    document.getElementById('login-error').textContent = '';
  }
}

const regForm = document.getElementById('register-form');
regForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const username = document.getElementById('reg-username').value.trim();
  const password = document.getElementById('reg-password').value;
  const email = document.getElementById('reg-email').value.trim();
  const mobilenumber = document.getElementById('reg-mobile').value.trim();
  document.getElementById('reg-error').textContent = '';
  if (!username || !password || !email || !mobilenumber) {
    document.getElementById('reg-error').textContent = 'All fields are mandatory';
    return;
  }
  try {
    const res = await apiFetch('/public/Signup', { method: 'POST', body: JSON.stringify({ username, password, email, mobilenumber }) });
    if (res && res.token) {
      localStorage.setItem('token', res.token);
      closeRegisterModal(true);
    } else {
      // try login after successful signup
      const loginRes = await apiFetch('/public/login', { method: 'POST', body: JSON.stringify({ username, password }) });
      if (loginRes && loginRes.token) {
        localStorage.setItem('token', loginRes.token);
        closeRegisterModal(true);
      } else {
        throw new Error('Registration succeeded but login failed');
      }
    }
  } catch (err) {
    console.error(err);
    document.getElementById('reg-error').textContent = err.message || 'Registration failed';
  }
});

// locations
async function fetchLocations() {
  try {
    const res = await apiFetch('/user/locations', { method: 'GET' });
    console.log("locations");
    console.log(res);
    return res || [];
  } catch (e) {
    // return ['Piler','Hyderabad','Bangalore','Chennai'];
    return ['Hyderabad'];
  }
}
async function loadLocationOptions() {
  const list = await fetchLocations();
  const select = document.getElementById('loc-select');
  select.innerHTML = '';
  list.forEach(l => {
    const opt = document.createElement('option');
    opt.value = l;
    opt.textContent = l;
    select.appendChild(opt);
  });
}
document.getElementById('loc-continue').onclick = () => {
  const sel = document.getElementById('loc-select').value;
  if (!sel) return alert('Select a location');
  localStorage.setItem('location', sel);
  loadMovies(sel);
  showView('view-movies');
};

// detect locale (non-blocking)
async function detectLocation() {
  try {
    const r = await fetch('https://ipapi.co/json/');
    const j = await r.json();
    if (j && j.city) {
      await loadLocationOptions();
      const select = document.getElementById('loc-select');
      for (let i=0;i<select.options.length;i++){
        if (select.options[i].value.toLowerCase().includes(j.city.toLowerCase())) {
          select.selectedIndex = i; break;
        }
      }
    } else {
      await loadLocationOptions();
    }
  } catch (e) {
    await loadLocationOptions();
  }
}

// movies
async function loadMovies(locationName) {
  document.getElementById('movies-title').textContent = 'Movies in ' + locationName;
  const grid = document.getElementById('movies-grid');
  grid.innerHTML = '<div class="muted">Loading...</div>';
  try {
    const res = await apiFetch('/user/locationname/' + encodeURIComponent(locationName) + '/movies');
    const movies = res || [];
    grid.innerHTML = '';
    movies.forEach(m => {
      const card = document.createElement('div'); card.className = 'movie-card';
      card.innerHTML = `<div class="movie-title">${escapeHTML(m.moviename || m.title)}</div>
        <div class="muted">${escapeHTML(m.genre || '')}</div>
        <div class="muted small">${escapeHTML((m.description || '').slice(0,120))}</div>`;
      card.onclick = () => openMovieDetail(m);
      grid.appendChild(card);
    });
    if (movies.length===0) grid.innerHTML = '<div class="muted">No movies found.</div>';
  } catch (err) {
    console.error(err);
    grid.innerHTML = '<div class="muted">Failed to load movies.</div>';
  }
}

function escapeHTML(s){ if(!s) return ''; return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

// movie detail and theatres
let CURRENT_MOVIE = null;
async function openMovieDetail(movie) {
  CURRENT_MOVIE = movie;
  document.getElementById('md-title').textContent = movie.moviename || movie.title;
  document.getElementById('md-genre').textContent = movie.genre || '';
  document.getElementById('md-desc').textContent = movie.description || '';
  const loc = localStorage.getItem('location');
  const listDiv = document.getElementById('theatres-list');
  listDiv.innerHTML = 'Loading theatres...';
  try {
    const res = await apiFetch('/user/locationname/' + encodeURIComponent(loc) + '/movie/' + encodeURIComponent(movie.moviename || movie.title) + '/theatres');
    const theatres = res || [];
    listDiv.innerHTML = '';
    theatres.forEach(t => {
      const container = document.createElement('div');
      container.innerHTML = `<div class="muted">${escapeHTML(t.address || '')}</div>
        <div><strong>${escapeHTML(t.theatrename || t.name)}</strong></div>`;
      const shows = (t.showTimes || t.showtimes || []).map(st => {
        const time = st.starttime ? new Date(st.starttime).toLocaleString() : (st.time || '');
        const btn = document.createElement('button');
        btn.className = 'btn small';
        btn.textContent = time;
        btn.onclick = () => selectShow(t.theatrename, t.address, st.starttime || st.time);
        return btn;
      });
      const showsWrap = document.createElement('div');
      shows.forEach(s => showsWrap.appendChild(s));
      container.appendChild(showsWrap);
      listDiv.appendChild(container);
    });
    if (theatres.length===0) listDiv.innerHTML = '<div class="muted">No theatres found.</div>';
  } catch (err) {
    console.error(err);
    listDiv.innerHTML = '<div class="muted">Failed to load theatres.</div>';
  }
  showView('view-moviedetail');
}

document.getElementById('back-to-movies').onclick = () => showView('view-movies');

// select show and seats
function selectShow(theatrename, address, showtime) {
  const payload = {
    locationname: localStorage.getItem('location'),
    moviename: CURRENT_MOVIE.moviename || CURRENT_MOVIE.title,
    theatrename,
    showtime,
    address
  };
  localStorage.setItem('selectedShow', JSON.stringify(payload));
  prepareSeats(payload);
  showView('view-seats');
}

let SELECTED_SEATS = [];
function prepareSeats(payload) {
  document.getElementById('seats-header').textContent = `${payload.moviename} \u2014 ${payload.theatrename} @ ${new Date(payload.showtime).toLocaleString()}`;
  const grid = document.getElementById('seats-grid');
  grid.innerHTML = '';
  SELECTED_SEATS = [];
  SELECTED_SEATS_CLASS='';
  const seats = [];
  for (let i=1;i<=100;i++){
    seats.push({ id: 'S'+i, number: i, cls: i<=50 ? 'Gold' : 'Diamond', status: 'AVAILABLE' });
  }
  seats.forEach((s, idx) => {
    const btn = document.createElement('button');
    btn.className = 'seat ' + (s.cls==='Gold' ? 'seat-gold' : 'seat-diamond');
    btn.textContent = s.number;
    btn.dataset.seatId = s.id;
    btn.onclick = () => {
      SELECTED_SEATS_CLASS=s.cls;
      toggleSeatSelection(s.id, btn);
    };
    grid.appendChild(btn);
  });
 
  console.log(SELECTED_SEATS_CLASS);
  updateSeatSummary();
}


function toggleSeatSelection(seatId, btn) {
  const idx = SELECTED_SEATS.indexOf(seatId);
  if (idx >= 0) {
    SELECTED_SEATS.splice(idx,1);
    btn.classList.remove('seat-selected');
  } else {
    SELECTED_SEATS.push(seatId);
    btn.classList.add('seat-selected');
  }
  updateSeatSummary();
}

function updateSeatSummary() {
  document.getElementById('sel-count').textContent = SELECTED_SEATS.length;
  document.getElementById('sel-total').textContent = SELECTED_SEATS.length * PRICE_PER_SEAT;
}

document.getElementById('back-to-theatres').onclick = () => showView('view-moviedetail');

document.getElementById('proceed-pay').onclick = () => {
  if (SELECTED_SEATS.length === 0) return alert('Select seats first');
  const checkout = {
    show: JSON.parse(localStorage.getItem('selectedShow')),
    seats: SELECTED_SEATS_CLASS+" - "+SELECTED_SEATS.join(", "),
    amount: SELECTED_SEATS.length * PRICE_PER_SEAT,
    userid: 'me'
  };
  localStorage.setItem('checkout', JSON.stringify(checkout));
  document.getElementById('payment-summary').innerText =
    `${checkout.show.moviename}\n${checkout.show.theatrename} \u2014 ${new Date(checkout.show.showtime).toLocaleString()}\n` +
    `Seats: ${checkout.seats}\nEstimated total: \u20B9${checkout.amount}`;
  document.getElementById('payment-status').textContent = '';
  document.getElementById('retry-verification').classList.add('hidden');
  showView('view-payment');
};

let pendingRazorpayResponse = null;

async function verifyRazorpayPayment(paymentResponse) {
  const status = document.getElementById('payment-status');
  const retryButton = document.getElementById('retry-verification');
  const payButton = document.getElementById('pay-now');
  status.textContent = 'Verifying payment and confirming your ticket...';
  retryButton.classList.add('hidden');
  payButton.disabled = true;

  try {
    const ticket = await apiFetch('/api/razorpay/verify', {
      method: 'POST',
      body: JSON.stringify({
        orderId: paymentResponse.razorpay_order_id,
        paymentId: paymentResponse.razorpay_payment_id,
        signature: paymentResponse.razorpay_signature
      })
    });
    pendingRazorpayResponse = null;
    document.getElementById('ticket-json').textContent = JSON.stringify(ticket, null, 2);
    showView('view-ticket');
  } catch (err) {
    console.error(err);
    pendingRazorpayResponse = paymentResponse;
    status.textContent = 'Payment was submitted, but ticket confirmation could not be completed. Retry verification before paying again.';
    retryButton.classList.remove('hidden');
  } finally {
    payButton.disabled = false;
  }
}

// Create a backend-priced Razorpay order, open Checkout, then verify its callback.
document.getElementById('pay-now').onclick = async () => {
  const checkout = JSON.parse(localStorage.getItem('checkout') || 'null');
  if (!checkout) return alert('Nothing to pay for');
  const payButton = document.getElementById('pay-now');
  const status = document.getElementById('payment-status');
  if (!window.Razorpay) {
    status.textContent = 'Razorpay Checkout did not load. Check your connection and refresh the page.';
    return;
  }

  payButton.disabled = true;
  status.textContent = 'Creating a secure payment order...';
  try {
    const bookingPayload = {
      locationname: checkout.show.locationname,
      moviename: checkout.show.moviename,
      theatrename: checkout.show.theatrename,
      showtime: checkout.show.showtime,
      address: checkout.show.address,
      seats: checkout.seats
    };
    const order = await apiFetch('/api/razorpay/orders', {
      method: 'POST',
      body: JSON.stringify(bookingPayload)
    });

    document.getElementById('payment-summary').innerText =
      `${bookingPayload.moviename}\n${bookingPayload.theatrename} \u2014 ${new Date(bookingPayload.showtime).toLocaleString()}\n` +
      `Seats: ${bookingPayload.seats}\nAmount: \u20B9${(order.amount / 100).toFixed(2)}`;
    status.textContent = 'Complete payment in the Razorpay window.';

    let paymentCallbackReceived = false;
    const razorpay = new Razorpay({
      key: order.keyId,
      order_id: order.orderId,
      amount: order.amount,
      currency: order.currency,
      name: 'BookMyMovie',
      description: `Movie tickets for ${bookingPayload.moviename}`,
      handler: (response) => {
        paymentCallbackReceived = true;
        verifyRazorpayPayment(response);
      },
      modal: {
        ondismiss: () => {
          if (!paymentCallbackReceived) {
            payButton.disabled = false;
            status.textContent = 'Payment window closed. Your booking is not confirmed.';
          }
        }
      },
      theme: { color: '#6d5dfc' }
    });
    razorpay.on('payment.failed', (response) => {
      paymentCallbackReceived = true;
      payButton.disabled = false;
      status.textContent = response.error?.description || 'Payment failed. You can try again.';
    });
    razorpay.open();
  } catch (err) {
    console.error(err);
    status.textContent = 'Could not start payment: ' + (err.message || 'please try again');
    payButton.disabled = false;
  }
};

document.getElementById('retry-verification').onclick = () => {
  if (pendingRazorpayResponse) verifyRazorpayPayment(pendingRazorpayResponse);
};

document.getElementById('pay-cancel').onclick = () => showView('view-seats');
document.getElementById('done-home').onclick = () => { showView('view-home'); localStorage.removeItem('checkout'); localStorage.removeItem('selectedShow'); };

// bookings
async function loadMyBookings() {
  const el = document.getElementById('my-bookings-list');
  el.innerHTML = 'Loading...';
  try {
    const res = await apiFetch('/user/MyTickets',{method: 'GET'});
    const arr = res || [];
    el.innerHTML = '';
    arr.forEach(b => {
      const d = document.createElement('div'); d.className='card';
      d.innerHTML = `<div><strong>${escapeHTML(b.moviename)}</strong> \u2014 ${escapeHTML(b.theatrename)}</div>
        <div class="muted">${new Date(b.showtime).toLocaleString()}</div>
        <div>Seats: ${Array.isArray(b.seats)? b.seats.join(', '): b.seats}</div>`;
      el.appendChild(d);
    });
    if (arr.length===0) el.innerHTML='No bookings found.';
  } catch (err) {
    console.error(err);
    el.innerHTML = 'Failed to load bookings.';
  }
}

// init
(function init(){
  const token = localStorage.getItem('token');
  setLoggedIn(!!token);
  if (token) loadLocationOptions();
  showView('view-home');
})();
