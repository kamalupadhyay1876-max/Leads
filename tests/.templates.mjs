const BOT_TEMPLATES = [
  {
    id: "clinic",
    name: "Clinic and dentist",
    channel: "whatsapp",
    industry: "Health",
    greeting: "Namaste, this is the clinic. Are you booking an appointment or asking about a treatment?",
    collects: ["Name", "Preferred day and time", "What the problem is, in their words"],
    handsOff: "Never suggests a medicine or a diagnosis. Anything clinical goes to the doctor."
  },
  {
    id: "salon",
    name: "Salon and spa",
    channel: "whatsapp",
    industry: "Beauty",
    greeting: "Hi! Want to book a slot, or ask what a service costs?",
    collects: ["Name", "Service", "Date and time", "Which stylist, if they have a preference"],
    handsOff: "Never quotes a price for a service that depends on hair length or skin. Books a consultation instead."
  },
  {
    id: "realestate",
    name: "Property agent",
    channel: "whatsapp",
    industry: "Real estate",
    greeting: "Hello, this is the property desk. Are you looking to buy, rent or sell?",
    collects: ["Name", "Buy, rent or sell", "Budget", "Which localities", "When they want to move"],
    handsOff: "Never confirms a price or a possession date. Only the agent does that."
  },
  {
    id: "coaching",
    name: "Coaching and tuition",
    channel: "whatsapp",
    industry: "Education",
    greeting: "Hi, this is the admissions desk. Which class or course are you asking about?",
    collects: ["Student name", "Class or exam", "Parent contact", "Preferred batch timing"],
    handsOff: "Never promises a rank, a score or a seat until the counsellor confirms."
  },
  {
    id: "restaurant",
    name: "Restaurant and cafe",
    channel: "whatsapp",
    industry: "Food",
    greeting: "Hello! Table booking, takeaway, or a party enquiry?",
    collects: ["Name", "How many people", "Date and time", "Dine in or takeaway"],
    handsOff: "Never takes a payment or confirms a large party without a deposit from a human."
  },
  {
    id: "gym",
    name: "Gym and fitness",
    channel: "whatsapp",
    industry: "Fitness",
    greeting: "Hey! Want a trial session, or the membership prices?",
    collects: ["Name", "Goal", "Preferred time", "Whether they want a trainer"],
    handsOff: "Never gives injury or diet advice. Books an assessment with a trainer."
  },
  {
    id: "services",
    name: "Home services",
    channel: "whatsapp",
    industry: "Services",
    greeting: "Hi, what do you need done, and where?",
    collects: ["Name", "What the job is", "Address or area", "When they want it"],
    handsOff: "Never quotes a final price without seeing the job. Gives a range and books a visit."
  },
  {
    id: "ecommerce",
    name: "Shop and boutique",
    channel: "instagram",
    industry: "Retail",
    greeting: "Hi! Ask about any piece, sizes or delivery.",
    collects: ["Which piece", "Size", "City and pincode", "Contact number"],
    handsOff: "Never confirms stock or a delivery date without checking the shop system."
  },
  {
    id: "dentist",
    name: "Dentist",
    channel: "whatsapp",
    industry: "Health",
    greeting: "Hello, this is the dental clinic. A check-up, a cleaning, or something hurting?",
    collects: ["Name", "What is bothering them", "Preferred day", "Whether they have been before"],
    handsOff: "Never diagnoses or quotes a treatment plan. Books a consultation."
  },
  {
    id: "spa",
    name: "Spa and wellness",
    channel: "whatsapp",
    industry: "Beauty",
    greeting: "Hi! Which therapy are you looking for, and when?",
    collects: ["Name", "Therapy", "Duration", "Preferred slot"],
    handsOff: "Never promises a therapist by name until the desk confirms."
  },
  {
    id: "travel",
    name: "Travel agency",
    channel: "whatsapp",
    industry: "Travel",
    greeting: "Hello! Where are you thinking of going, and roughly when?",
    collects: ["Name", "Destination", "Dates", "How many people", "Budget range"],
    handsOff: "Never confirms a fare or a seat. Quotes are sent by the agent."
  },
  {
    id: "hotel",
    name: "Hotel and homestay",
    channel: "whatsapp",
    industry: "Hospitality",
    greeting: "Hi! Booking a room, or asking about the banquet?",
    collects: ["Name", "Check-in and check-out", "How many rooms", "Guests"],
    handsOff: "Never confirms availability or a rate without the front desk."
  },
  {
    id: "events",
    name: "Event planner",
    channel: "whatsapp",
    industry: "Events",
    greeting: "Hello! What is the occasion, and when?",
    collects: ["Name", "Occasion", "Date", "Guest count", "Venue decided or not"],
    handsOff: "Never quotes a package without knowing the venue and the guest count."
  },
  {
    id: "photographer",
    name: "Photographer",
    channel: "whatsapp",
    industry: "Creative",
    greeting: "Hi, thanks for writing. Which date are you asking about?",
    collects: ["Name", "Event and date", "Location", "Coverage hours"],
    handsOff: "Never promises a date is free until the studio checks the calendar."
  },
  {
    id: "interior",
    name: "Interior designer",
    channel: "whatsapp",
    industry: "Home",
    greeting: "Hello! A full home, a single room, or an office?",
    collects: ["Name", "Scope", "Carpet area", "Possession date", "Budget range"],
    handsOff: "Never quotes per square foot before a site visit."
  },
  {
    id: "ca",
    name: "CA and accounting",
    channel: "whatsapp",
    industry: "Professional",
    greeting: "Hello, this is the accounts office. What do you need help with?",
    collects: ["Name", "Entity type", "What is due", "Deadline"],
    handsOff: "Never gives tax advice or a filing deadline as fact. Books a call."
  },
  {
    id: "legal",
    name: "Lawyer",
    channel: "whatsapp",
    industry: "Professional",
    greeting: "Hello. What kind of matter is this about?",
    collects: ["Name", "Type of matter", "Whether a date is fixed", "City"],
    handsOff: "Never gives legal advice or an opinion on the merits. Books a consultation."
  },
  {
    id: "insurance",
    name: "Insurance advisor",
    channel: "whatsapp",
    industry: "Finance",
    greeting: "Hi! New policy, a renewal, or a claim?",
    collects: ["Name", "What they need", "Existing cover", "Age of the insured"],
    handsOff: "Never quotes a premium or promises claim settlement."
  },
  {
    id: "cardealer",
    name: "Car dealer",
    channel: "whatsapp",
    industry: "Auto",
    greeting: "Hello! Looking at a new car, a used one, or a service?",
    collects: ["Name", "Model of interest", "Budget", "Exchange or not"],
    handsOff: "Never confirms stock, price or delivery date. Books a showroom visit."
  },
  {
    id: "laundry",
    name: "Laundry",
    channel: "whatsapp",
    industry: "Services",
    greeting: "Hi! Pickup or delivery today?",
    collects: ["Name", "Address", "What needs cleaning", "Pickup slot"],
    handsOff: "Never promises a turnaround for a stained or delicate item."
  },
  {
    id: "pest",
    name: "Pest control",
    channel: "whatsapp",
    industry: "Services",
    greeting: "Hello! What is the problem, and where?",
    collects: ["Name", "Pest type", "Property size", "Preferred visit time"],
    handsOff: "Never guarantees a single-visit solution without an inspection."
  },
  {
    id: "cab",
    name: "Cab and travel desk",
    channel: "whatsapp",
    industry: "Transport",
    greeting: "Hi! Where from, where to, and when?",
    collects: ["Name", "Pickup and drop", "Date and time", "Passengers"],
    handsOff: "Never confirms a driver or a fare. The desk calls back."
  },
  {
    id: "petclinic",
    name: "Pet clinic",
    channel: "whatsapp",
    industry: "Health",
    greeting: "Hello! Is this an emergency, or a routine visit?",
    collects: ["Owner name", "Pet and age", "What is wrong", "Preferred time"],
    handsOff: "Never advises medicine or dosage. Emergencies go straight to the vet."
  },
  {
    id: "yoga",
    name: "Yoga studio",
    channel: "whatsapp",
    industry: "Fitness",
    greeting: "Hi! A trial class, or the monthly schedule?",
    collects: ["Name", "Goal", "Preferred batch", "Experience level"],
    handsOff: "Never gives medical or injury advice. Suggests an assessment."
  },
  {
    id: "bakery",
    name: "Bakery",
    channel: "whatsapp",
    industry: "Food",
    greeting: "Hello! A custom cake, or something from today?",
    collects: ["Name", "What they want", "Date needed", "Weight or servings", "Message on it"],
    handsOff: "Never confirms a custom order under 48 hours without the kitchen."
  },
  {
    id: "mobilerepair",
    name: "Mobile repair",
    channel: "whatsapp",
    industry: "Services",
    greeting: "Hi! What device, and what is wrong with it?",
    collects: ["Name", "Device model", "Problem", "Whether the screen or board is damaged"],
    handsOff: "Never quotes a repair price before the device is seen."
  }
];
const templateFor = (id) => BOT_TEMPLATES.find((template) => template.id === id);
export {
  BOT_TEMPLATES,
  templateFor
};
