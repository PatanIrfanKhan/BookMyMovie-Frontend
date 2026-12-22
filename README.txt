BookMyMovie Frontend (Vanilla Modern)
Folder name: bookmymovie-frontend

How to run:
1. Extract the folder and open it in VS Code.
2. Install Live Server extension and open index.html with Live Server.
3. Ensure backend runs at http://localhost:8080/BookMyMovie
4. The app uses these endpoints:
   POST /public/login
   POST /public/Signin
   GET /location/list (fallback if not present)
   GET /location/name/{location}/movies
   GET /user/name/{location}/movie/{moviename}/theatres
   POST /BookTickets
   GET /bookings/me

Payments are simulated now (no Razorpay). After payment integration is needed, we'll replace simulation with real flow.
