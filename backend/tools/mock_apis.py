from langchain_core.tools import tool
import requests
import os
from datetime import datetime, timedelta
from dotenv import load_dotenv

load_dotenv(override=True)

_BASE_COSTS_USD = {
    "tunis": (15, 30), "tunisia": (15, 30),
    "paris": (80, 150), "france": (80, 150),
    "london": (90, 160), "uk": (90, 160), "england": (90, 160),
    "new york": (100, 180), "usa": (100, 180), "united states": (100, 180),
    "tokyo": (60, 120), "japan": (60, 120),
    "dubai": (70, 140), "uae": (70, 140),
    "cairo": (20, 40), "egypt": (20, 40),
    "istanbul": (25, 50), "turkey": (25, 50),
    "bangkok": (20, 50), "thailand": (20, 50),
    "singapore": (50, 100),
    "sydney": (70, 130), "australia": (70, 130),
    "berlin": (60, 100), "germany": (60, 100),
    "rome": (60, 100), "italy": (60, 100),
    "barcelona": (60, 100), "spain": (60, 100),
    "amsterdam": (70, 120), "netherlands": (70, 120),
    "prague": (30, 60),
    "budapest": (25, 50),
    "lisbon": (40, 80), "portugal": (40, 80),
    "athens": (40, 80), "greece": (40, 80),
    "marrakech": (20, 45), "morocco": (20, 45),
    "bali": (25, 55), "indonesia": (25, 55),
    "nairobi": (30, 60), "kenya": (30, 60),
}

_CURRENCY_MAP = {
    "tunis": "TND", "tunisia": "TND",
    "paris": "EUR", "france": "EUR", "berlin": "EUR", "germany": "EUR",
    "rome": "EUR", "italy": "EUR", "barcelona": "EUR", "spain": "EUR",
    "amsterdam": "EUR", "netherlands": "EUR", "lisbon": "EUR", "portugal": "EUR",
    "athens": "EUR", "greece": "EUR",
    "london": "GBP", "uk": "GBP", "england": "GBP",
    "new york": "USD", "usa": "USD", "united states": "USD",
    "tokyo": "JPY", "japan": "JPY",
    "dubai": "AED", "uae": "AED",
    "cairo": "EGP", "egypt": "EGP",
    "istanbul": "TRY", "turkey": "TRY",
    "bangkok": "THB", "thailand": "THB",
    "singapore": "SGD",
    "sydney": "AUD", "australia": "AUD",
    "prague": "CZK",
    "budapest": "HUF",
    "marrakech": "MAD", "morocco": "MAD",
    "bali": "IDR", "indonesia": "IDR",
    "nairobi": "KES", "kenya": "KES",
}


@tool
def get_weather(destination: str) -> str:
    """Get the current real weather for a given destination using OpenWeatherMap."""
    api_key = os.getenv("OPENWEATHER_API_KEY")
    if not api_key:
        return f"Weather data unavailable — set OPENWEATHER_API_KEY in .env (free at openweathermap.org)."

    try:
        resp = requests.get(
            "http://api.openweathermap.org/data/2.5/weather",
            params={"q": destination, "appid": api_key, "units": "metric"},
            timeout=10,
        )
        if resp.status_code == 200:
            d = resp.json()
            temp = d["main"]["temp"]
            feels = d["main"]["feels_like"]
            desc = d["weather"][0]["description"].title()
            humidity = d["main"]["humidity"]
            wind = d["wind"]["speed"]
            return (
                f"Current weather in {destination}: {desc}, {temp:.1f}°C "
                f"(feels like {feels:.1f}°C), humidity {humidity}%, wind {wind} m/s."
            )
        if resp.status_code == 404:
            return f"City '{destination}' not found in weather service — try a nearby major city name."
        return f"Weather service returned {resp.status_code} for {destination}."
    except requests.Timeout:
        return f"Weather request timed out for {destination}."
    except Exception as e:
        return f"Could not fetch weather for {destination}: {e}"


def _amadeus_token():
    client_id = os.getenv("AMADEUS_CLIENT_ID")
    client_secret = os.getenv("AMADEUS_CLIENT_SECRET")
    if not client_id or not client_secret:
        return None
    try:
        resp = requests.post(
            "https://test.api.amadeus.com/v1/security/oauth2/token",
            data={
                "grant_type": "client_credentials",
                "client_id": client_id,
                "client_secret": client_secret,
            },
            timeout=10,
        )
        if resp.status_code == 200:
            return resp.json().get("access_token")
    except Exception:
        pass
    return None


@tool
def get_hotels(destination: str, budget: float) -> str:
    """Get real hotel recommendations for a destination and total budget using Amadeus API."""
    token = _amadeus_token()

    if not token:
        per_night = budget / 7
        if per_night < 50:
            tier = "budget hostels/guesthouses (~$20–40/night)"
        elif per_night < 150:
            tier = "3-star hotels (~$80–150/night)"
        else:
            tier = "4–5 star hotels (~$200+/night)"
        return (
            f"For a ${budget} budget in {destination}, consider {tier}. "
            f"Set AMADEUS_CLIENT_ID and AMADEUS_CLIENT_SECRET in .env for live listings."
        )

    headers = {"Authorization": f"Bearer {token}"}

    try:
        # Resolve city name → IATA code
        loc = requests.get(
            "https://test.api.amadeus.com/v1/reference-data/locations",
            headers=headers,
            params={"keyword": destination, "subType": "CITY", "page[limit]": 1},
            timeout=10,
        )
        if loc.status_code != 200 or not loc.json().get("data"):
            return f"Could not resolve '{destination}' to a city code in Amadeus."

        city = loc.json()["data"][0]
        city_code = city["iataCode"]
        city_name = city["name"].title()

        # Get hotel list for city
        h_list = requests.get(
            "https://test.api.amadeus.com/v1/reference-data/locations/hotels/by-city",
            headers=headers,
            params={"cityCode": city_code, "ratings": "3,4,5"},
            timeout=10,
        )
        hotels = (h_list.json().get("data") or [])[:10]
        if not hotels:
            return f"No hotels found in {city_name} via Amadeus."

        hotel_ids = [h["hotelId"] for h in hotels]

        # Get live pricing
        check_in = (datetime.now() + timedelta(days=30)).strftime("%Y-%m-%d")
        check_out = (datetime.now() + timedelta(days=31)).strftime("%Y-%m-%d")
        offers = requests.get(
            "https://test.api.amadeus.com/v3/shopping/hotel-offers",
            headers=headers,
            params={
                "hotelIds": ",".join(hotel_ids),
                "adults": 1,
                "checkInDate": check_in,
                "checkOutDate": check_out,
                "currencyCode": "USD",
            },
            timeout=15,
        )

        if offers.status_code != 200:
            names = [h.get("name", "Hotel") for h in hotels[:4]]
            return f"Hotels in {city_name}: {', '.join(names)}. Live pricing unavailable."

        lines = []
        within_budget = []
        for entry in (offers.json().get("data") or [])[:6]:
            name = entry["hotel"]["name"].title()
            offer = entry["offers"][0]
            price = float(offer["price"]["total"])
            rating = entry["hotel"].get("rating", "?")
            lines.append(f"  • {name} ({rating}★): ${price:.0f}/night")
            if price * 7 <= budget:
                within_budget.append(f"{name} (${price:.0f}/night)")

        result = f"Hotels in {city_name}:\n" + "\n".join(lines)
        if within_budget:
            result += f"\n\nFits your ${budget} budget: {', '.join(within_budget[:3])}"
        elif lines:
            result += f"\n\nNote: Options above exceed a ${budget} total budget — consider a shorter stay or budget tier."
        return result

    except requests.Timeout:
        return f"Hotel search timed out for {destination}."
    except Exception as e:
        return f"Hotel search failed: {e}"


@tool
def estimate_daily_cost(destination: str) -> str:
    """Estimate real daily food and transport costs, with live currency conversion."""
    dest_lower = destination.lower()

    low_usd, high_usd = 50, 120
    for key, costs in _BASE_COSTS_USD.items():
        if key in dest_lower:
            low_usd, high_usd = costs
            break

    local_currency = "USD"
    for key, curr in _CURRENCY_MAP.items():
        if key in dest_lower:
            local_currency = curr
            break

    result = f"Estimated daily cost in {destination}: ${low_usd}–${high_usd} USD"

    if local_currency != "USD":
        api_key = os.getenv("EXCHANGERATE_API_KEY")
        if api_key:
            try:
                resp = requests.get(
                    f"https://v6.exchangerate-api.com/v6/{api_key}/pair/USD/{local_currency}",
                    timeout=10,
                )
                if resp.status_code == 200:
                    rate = resp.json().get("conversion_rate", 1)
                    lo = low_usd * rate
                    hi = high_usd * rate
                    fmt = f"{lo:,.0f}–{hi:,.0f}" if rate > 100 else f"{lo:.0f}–{hi:.0f}"
                    result += f" ({fmt} {local_currency})"
            except Exception:
                pass

    result += " per person (food + local transport)."
    return result
