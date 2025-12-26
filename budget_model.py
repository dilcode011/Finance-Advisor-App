import pandas as pd
import numpy as np

def train_and_predict(df):
    """Predicts next month's expense based on historical monthly totals.
       Returns the predicted amount (float) or None if prediction fails.
    """
    print("\nPredicting next month's expense...") # Keep console log for backend info

    if df.empty:
        print(" No expense data provided.")
        return None

    df['date'] = pd.to_datetime(df['date'])
    df_model = df.set_index('date')
    monthly_total = df_model['amount'].resample('ME').sum()
    monthly_total = monthly_total[monthly_total > 0]

    if len(monthly_total) < 2:
        print(" Not enough monthly data (at least 2 months with expenses needed).")
        return None

    try:
        last_diff = monthly_total.diff().iloc[-1]
        if pd.isna(last_diff) and len(monthly_total) >= 2:
             last_diff = monthly_total.iloc[-1] - monthly_total.iloc[-2]
        elif pd.isna(last_diff):
             print(" Could not calculate difference for prediction.")
             return None

        prediction = monthly_total.iloc[-1] + last_diff
        prediction = max(0, prediction) # Ensure non-negative

        print(f" Predicted total for next month: ₹{prediction:.2f}") # Keep console log
        return float(prediction) # Return the value
    except IndexError:
         print(" Error calculating prediction. Need at least two months of data.")
         return None
    except Exception as e: # Catch any other unexpected error
        print(f" Unexpected error during prediction: {e}")
        return None