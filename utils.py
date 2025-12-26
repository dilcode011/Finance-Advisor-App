import pandas as pd
from datetime import datetime



def calculate_summary(df):
    """Calculates a summary of expenses for the current month.
       Returns a dictionary of category totals and the overall total.
    """
    if df.empty:
        return {}, 0.0

    df['date'] = pd.to_datetime(df['date'])
    current_month_num = datetime.now().month
    current_year_num = datetime.now().year
    this_month = df[(df['date'].dt.month == current_month_num) & (df['date'].dt.year == current_year_num)]

    if this_month.empty:
        return {}, 0.0

    summary = this_month.groupby('category')['amount'].sum()
    total = summary.sum()
    summary_dict = summary.to_dict()
    summary_dict = {k: float(v) for k, v in summary_dict.items()}

    return summary_dict, float(total)


def get_monthly_trend_data(df):
    """Calculates monthly total expenses and returns data suitable for charting.
       Returns a dictionary { 'YYYY-MM': total_amount }
    """
    if df.empty:
        return {}

    df['date'] = pd.to_datetime(df['date'])
    df_vis = df.set_index('date')
    monthly = df_vis['amount'].resample('ME').sum()

    monthly.index = monthly.index.strftime('%Y-%m')


    monthly_dict = monthly.to_dict()
    monthly_dict = {k: float(v) for k, v in monthly_dict.items()}

    return monthly_dict