import pandas as pd
import hashlib
from datetime import datetime
import os

from flask import Flask, request, jsonify, session
from flask_cors import CORS

from pymongo.mongo_client import MongoClient
from pymongo.server_api import ServerApi
from bson.objectid import ObjectId
from dotenv import load_dotenv

load_dotenv()
MONGO_URI = os.getenv("MONGO_URI")
DB_NAME = os.getenv("DB_NAME")

def calculate_summary(df):
    """Monthly expense summary for current month."""
    if df.empty:
        return {}, 0.0
    df['date'] = pd.to_datetime(df['date'])
    current_month = datetime.now().strftime('%Y-%m')
    this_month = df[df['date'].dt.strftime('%Y-%m') == current_month]
    if this_month.empty:
        return {}, 0.0
    summary = this_month.groupby('category')['amount'].sum()
    summary_dict = {k: float(v) for k, v in summary.to_dict().items()}
    return summary_dict, float(summary.sum())

def get_monthly_trend_data(df):
    """Monthly expense trends."""
    if df.empty:
        return {}
    df['date'] = pd.to_datetime(df['date'])
    monthly = df.set_index('date')['amount'].resample('ME').sum()
    monthly.index = monthly.index.strftime('%Y-%m')
    return {k: float(v) for k, v in monthly.to_dict().items()}

def train_and_predict(df):
    """Simple next month prediction (avg of last 2 months)."""
    if len(df) < 2:
        return None
    df['date'] = pd.to_datetime(df['date'])
    monthly_total = df.set_index('date')['amount'].resample('ME').sum()
    if len(monthly_total) < 2:
        return None
    avg = monthly_total.iloc[-2:].mean()
    return float(max(0, avg))


app = Flask(__name__)
app.secret_key = os.getenv("FLASK_SECRET_KEY")

CORS(
    app,
    resources={r"/*": {"origins": ["http://127.0.0.1:5500", "http://localhost:5500"]}},
    supports_credentials=True,
)

def get_mongo_db():
    """Connect to MongoDB and return db."""
    if not MONGO_URI or not DB_NAME:
        print(" MONGO_URI or DB_NAME not set. Check your .env file.")
        return None
    try:
        client = MongoClient(MONGO_URI, server_api=ServerApi("1"))
        db = client[DB_NAME]
        client.admin.command("ping")
        return db
    except Exception as e:
        print(f" Error connecting to MongoDB: {e}")
        return None


def setup_database_on_startup():
    db = get_mongo_db()
    if db is None:
        print(" Could not connect to MongoDB for initial setup.")
        return
    try:
        db.users.create_index("email", unique=True)
        db.expenses.create_index("user_id")
        print(" MongoDB indexes checked/created.")
    except Exception as e:
        print(f" Error creating indexes: {e}")


def hash_password(password):
    return hashlib.sha256(password.encode()).hexdigest()

def verify_password(stored_hash, provided_password):
    return stored_hash == hash_password(provided_password)


def load_expenses_to_df(user_id: str):
    db = get_mongo_db()
    if db is None:
        return pd.DataFrame()
    try:
        cursor = db.expenses.find(
            {"user_id": user_id},
            {"_id": 0, "date": 1, "category": 1, "amount": 1},
        )
        expenses_list = list(cursor)
        df = pd.DataFrame(expenses_list)
        return df
    except Exception as e:
        print(f"Error loading expenses to DataFrame: {e}")
        return pd.DataFrame()


@app.route("/signup", methods=["POST"])
def signup_user():
    data = request.get_json() or {}
    email = data.get("email")
    password = data.get("password")

    if not email or not password:
        return jsonify({"success": False, "message": "Email and password required"}), 400

    db = get_mongo_db()
    if db is None:
        return jsonify({"success": False, "message": "Database connection error"}), 500

    try:
        existing = db.users.find_one({"email": email})
        if existing:
            return jsonify({"success": False, "message": "Email already exists"}), 409

        password_hash = hash_password(password)
        user_doc = {"email": email, "password_hash": password_hash}
        result = db.users.insert_one(user_doc)
        if not result.inserted_id:
            return jsonify({"success": False, "message": "User creation failed"}), 500

        return jsonify({"success": True, "message": "Signup successful! Please log in."}), 201
    except Exception as e:
        print(f"MongoDB Error (signup): {e}")
        return jsonify({"success": False, "message": f"Database error: {e}"}), 500


@app.route("/login", methods=["POST"])
def login_user():
    data = request.get_json() or {}
    email = data.get("email")
    password = data.get("password")

    if not email or not password:
        return jsonify({"success": False, "message": "Email and password required"}), 400

    db = get_mongo_db()
    if db is None:
        return jsonify({"success": False, "message": "Database connection error"}), 500

    try:
        user_record = db.users.find_one({"email": email})
        if user_record and verify_password(user_record["password_hash"], password):
            user_id_str = str(user_record["_id"])
            session["user_id"] = user_id_str
            session["user_email"] = email

            user_name = email.split("@")[0]
            return jsonify(
                {
                    "success": True,
                    "message": "Login successful!",
                    "user": {"id": user_id_str, "name": user_name},
                }
            ), 200
        else:
            return jsonify({"success": False, "message": "Invalid email or password"}), 401
    except Exception as e:
        print(f"MongoDB Error (login): {e}")
        return jsonify({"success": False, "message": f"Database error: {e}"}), 500


@app.route("/logout", methods=["POST"])
def logout_user():
    session.pop("user_id", None)
    session.pop("user_email", None)
    return jsonify({"success": True, "message": "Logged out successfully"}), 200

@app.route('/login_google_mock', methods=['POST'])
def login_google_mock():
    db = get_mongo_db()
    if db is None: return jsonify({'success': False, 'message': 'Database connection error'}), 500

    email = "demo_google_user@example.com"
    
    try:
        user_record = db.users.find_one({"email": email})
        
        if not user_record:
            password_hash = hash_password("demo_password")
            user_data = {
                "email": email,
                "password_hash": password_hash
            }
            result = db.users.insert_one(user_data)
            user_id_str = str(result.inserted_id)
        else:
            user_id_str = str(user_record['_id'])

        session['user_id'] = user_id_str
        session['user_email'] = email
        
        return jsonify({
            'success': True,
            'message': 'Google Login (Mock) successful!',
            'user': {'id': user_id_str, 'name': 'Google User'}
        }), 200

    except Exception as e:
        print(f"MongoDB Error: {e}")
        return jsonify({'success': False, 'message': f'Database error: {e}'}), 500


@app.route("/expenses", methods=["GET"])
def get_expenses():
    if "user_id" not in session:
        return jsonify({"success": False, "message": "Unauthorized"}), 401

    user_id = session["user_id"]
    db = get_mongo_db()
    if db is None:
        return jsonify({"success": False, "message": "Database connection error"}), 500

    try:
        cursor = db.expenses.find({"user_id": user_id}).sort("date", -1)
        expenses_data = [
            {
                "expense_id": str(doc["_id"]),
                "date": doc["date"],
                "category": doc["category"],
                "amount": float(doc["amount"]),
            }
            for doc in cursor
        ]
        return jsonify({"success": True, "expenses": expenses_data}), 200
    except Exception as e:
        print(f"MongoDB Error (get_expenses): {e}")
        return jsonify({"success": False, "message": f"Database error: {e}"}), 500


@app.route("/expenses", methods=["POST"])
def add_expense_api():
    if "user_id" not in session:
        return jsonify({"success": False, "message": "Unauthorized"}), 401

    data = request.get_json() or {}
    user_id = session["user_id"]
    date_str = data.get("date")
    category = data.get("category")
    amount = data.get("amount")


    if not all([date_str, category, amount]):
        return jsonify(
            {"success": False, "message": "Missing data (date, category, amount)"}
        ), 400

    try:
        datetime.strptime(date_str, "%Y-%m-%d")  
        amount_float = float(amount)
        if amount_float < 0:
            raise ValueError("Amount cannot be negative")
    except ValueError as e:
        return jsonify({"success": False, "message": f"Invalid data: {e}"}), 400

    db = get_mongo_db()
    if db is None:
        return jsonify({"success": False, "message": "Database connection error"}), 500

    try:
        expense_doc = {
            "user_id": user_id,  
            "date": date_str,
            "category": category,
            "amount": amount_float,
        }
        result = db.expenses.insert_one(expense_doc)
        new_doc = db.expenses.find_one({"_id": result.inserted_id})
        formatted = {
            "expense_id": str(new_doc["_id"]),
            "date": new_doc["date"],
            "category": new_doc["category"],
            "amount": float(new_doc["amount"]),
        }
        return (
            jsonify({"success": True, "message": "Expense added", "expense": formatted}),
            201,
        )
    except Exception as e:
        print(f"MongoDB Error (add_expense): {e}")
        return jsonify({"success": False, "message": f"Database error: {e}"}), 500


@app.route("/summary", methods=["GET"])
def get_summary():
    if "user_id" not in session:
        return jsonify({"success": False, "message": "Unauthorized"}), 401

    user_id = session["user_id"]
    df = load_expenses_to_df(user_id)

    try:
        if df.empty:
            return jsonify({"success": True, "summary": {}, "total": 0.0}), 200

        summary_data, total = calculate_summary(df)
        return jsonify({"success": True, "summary": summary_data, "total": total}), 200
    except Exception as e:
        return jsonify({"success": False, "message": f"Error calculating summary: {e}"}), 500


@app.route("/predict", methods=["GET"])
def predict_expense_api():
    if "user_id" not in session:
        return jsonify({"success": False, "message": "Unauthorized"}), 401

    user_id = session["user_id"]
    df = load_expenses_to_df(user_id)

    try:
        if df.empty or len(df) < 2:
            return jsonify(
                {
                    "success": False,
                    "message": "Not enough data for prediction (Need at least 2 entries)",
                }
            ), 400

        prediction_result = train_and_predict(df.copy())
        if prediction_result is None:
            return jsonify(
                {
                    "success": False,
                    "message": "Prediction could not be calculated (Need 2 months of data)",
                }
            ), 500
        else:
            return jsonify({"success": True, "prediction": prediction_result}), 200
    except Exception as e:
        return jsonify({"success": False, "message": f"Error during prediction: {e}"}), 500


@app.route("/monthly_trends", methods=["GET"])
def get_trends():
    if "user_id" not in session:
        return jsonify({"success": False, "message": "Unauthorized"}), 401

    user_id = session["user_id"]
    df = load_expenses_to_df(user_id)

    try:
        if df.empty:
            return jsonify({"success": True, "trends": {}}), 200

        monthly_data = get_monthly_trend_data(df.copy())
        return jsonify({"success": True, "trends": monthly_data}), 200
    except Exception as e:
        return jsonify({"success": False, "message": f"Error getting trends: {e}"}), 500


if __name__ == "__main__":
    setup_database_on_startup()
    print(" Starting Flask server with MongoDB...")
    app.run(host="127.0.0.1", port=5000, debug=True)