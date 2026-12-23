import { Candle, StrategyResult } from "../types";

export interface StrategyParams {
  rsi_len: number;
  oversold: number;
  overbought: number;
  fast_len: number;
  stop_loss_pct: number;
  take_profit_pct: number;
}

export const defaultParams: StrategyParams = {
  rsi_len: 14,
  oversold: 35,
  overbought: 65,
  fast_len: 50,
  stop_loss_pct: 0.003,
  take_profit_pct: 0.006,
};

export function execute(candles: Candle[], params: StrategyParams = defaultParams): StrategyResult {
  const trades: any[] = [];
  const equityCurve: number[] = [10000];
  let capital = 10000;

  const { rsi_len, oversold, overbought, fast_len, stop_loss_pct, take_profit_pct } = params;

  if (candles.length < Math.max(rsi_len, fast_len) + 10) {
    return { trades, equityCurve, finalCapital: capital, winRate: 0, profitFactor: 0, totalTrades: 0, netProfitPct: 0 };
  }

  // Calculate EMA for trend filter
  const ema: number[] = new Array(candles.length).fill(0);
  const k = 2 / (fast_len + 1);
  for (let i = 0; i < candles.length; i++) {
    if (i === 0) {
      ema[i] = candles[i].close;
    } else {
      ema[i] = candles[i].close * k + ema[i - 1] * (1 - k);
    }
  }

  // Calculate RSI properly without truncation/syntax errors
  const rsi: number[] = new Array(candles.length).fill(50);
  let avgGain = 0;
  let avgLoss = 0;

  for (let i = 1; i <= rsi_len && i < candles.length; i++) {
    const change = candles[i].close - candles[i - 1].close;
    if (change > 0) avgGain += change;
    else avgLoss -= change;
  }
  avgGain /= rsi_len;
  avgLoss /= rsi_len;

  for (let i = rsi_len + 1; i < candles.length; i++) {
    const change = candles[i].close - candles[i - 1].close;
    const gain = change > 0 ? change : 0;
    const loss = change < 0 ? -change : 0;
    avgGain = (avgGain * (rsi_len - 1) + gain) / rsi_len;
    avgLoss = (avgLoss * (rsi_len - 1) + loss) / rsi_len;
    if (avgLoss === 0) {
      rsi[i] = 100;
    } else {
      const rs = avgGain / avgLoss;
      rsi[i] = 100 - (100 / (1 + rs));
    }
  }

  let inPosition = false;
  let entryPrice = 0;
  let entryIndex = 0;
  let isLong = true;

  for (let i = Math.max(rsi_len, fast_len) + 1; i < candles.length; i++) {
    const price = candles[i].close;
    const timestamp = candles[i].timestamp;

    if (!inPosition) {
      // Long entry: RSI oversold and price above EMA trend filter
      if (rsi[i] < oversold && price > ema[i]) {
        inPosition = true;
        isLong = true;
        entryPrice = price;
        entryIndex = i;
      } 
      // Short entry: RSI overbought and price below EMA trend filter
      else if (rsi[i] > overbought && price < ema[i]) {
        inPosition = true;
        isLong = false;
        entryPrice = price;
        entryIndex = i;
      }
    } else {
      // Check stop loss and take profit
      const pnlPct = isLong ? (price - entryPrice) / entryPrice : (entryPrice - price) / entryPrice;
      const hitTP = pnlPct >= take_profit_pct;
      const hitSL = pnlPct <= -stop_loss_pct;

      if (hitTP || hitSL || i === candles.length - 1) {
        const exitPrice = price;
        const tradePnl = capital * 0.1 * (isLong ? (exitPrice - entryPrice) / entryPrice : (entryPrice - exitPrice) / entryPrice);
        capital += tradePnl;
        equityCurve.push(capital);

        trades.push({
          entryTime: candles[entryIndex].timestamp,
          exitTime: timestamp,
          entryPrice,
          exitPrice,
          type: isLong ? 'BUY' : 'SELL',
          pnl: tradePnl,
          pnlPercent: pnlPct * 100
        });

        inPosition = false;
      }
    }
  }

  const winningTrades = trades.filter(t => t.pnl > 0).length;
  const winRate = trades.length > 0 ? (winningTrades / trades.length) * 100 : 0;
  const grossProfit = trades.filter(t => t.pnl > 0).reduce((sum, t) => sum + t.pnl, 0);
  const grossLoss = Math.abs(trades.filter(t => t.pnl < 0).reduce((sum, t) => sum + t.pnl, 0));
  const profitFactor = grossLoss === 0 ? grossProfit : grossProfit / grossLoss;
  const netProfitPct = ((capital - 10000) / 10000) * 100;

  return {
    trades,
    equityCurve,
    finalCapital: capital,
    winRate,
    profitFactor,
    totalTrades: trades.length,
    netProfitPct
  };
}