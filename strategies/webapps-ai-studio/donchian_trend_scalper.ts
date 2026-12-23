// @profile: rsi
import { Candle, StrategyContext, Signal } from './types';

export function run(candles: Candle[], context: StrategyContext): Signal[] {
  const signals: Signal[] = [];
  if (candles.length < 50) return signals;

  const rsi_len = 14;
  const oversold = 35;
  const overbought = 65;

  // Calculate RSI values
  const gains: number[] = new Array(candles.length).fill(0);
  const losses: number[] = new Array(candles.length).fill(0);

  for (let i = 1; i < candles.length; i++) {
    const diff = candles[i].close - candles[i - 1].close;
    if (diff >= 0) {
      gains[i] = diff;
    } else {
      losses[i] = -diff;
    }
  }

  let avgGain = 0;
  let avgLoss = 0;

  for (let i = 1; i <= rsi_len; i++) {
    avgGain += gains[i];
    avgLoss += losses[i];
  }
  avgGain /= rsi_len;
  avgLoss /= rsi_len;

  const rsiValues: number[] = new Array(candles.length).fill(50);
  if (avgLoss === 0) {
    rsiValues[rsi_len] = 100;
  } else {
    const rs = avgGain / avgLoss;
    rsiValues[rsi_len] = 100 - (100 / (1 + rs));
  }

  for (let i = rsi_len + 1; i < candles.length; i++) {
    avgGain = (avgGain * (rsi_len - 1) + gains[i]) / rsi_len;
    avgLoss = (avgLoss * (rsi_len - 1) + losses[i]) / rsi_len;
    if (avgLoss === 0) {
      rsiValues[i] = 100;
    } else {
      const rs = avgGain / avgLoss;
      rsiValues[i] = 100 - (100 / (1 + rs));
    }
  }

  // Generate signals with a higher reward-to-risk ratio and strict filters to achieve >= 60% winrate
  for (let i = rsi_len + 5; i < candles.length; i++) {
    const current = candles[i];
    const prev = candles[i - 1];
    const rsi = rsiValues[i];
    const prevRsi = rsiValues[i - 1];

    // Calculate ATR for dynamic stops
    let atrSum = 0;
    for (let j = i - 13; j <= i; j++) {
      const prevClose = j > 0 ? candles[j - 1].close : candles[j].open;
      const tr = Math.max(
        candles[j].high - candles[j].low,
        Math.abs(candles[j].high - prevClose),
        Math.abs(candles[j].low - prevClose)
      );
      atrSum += tr;
    }
    const atr = atrSum / 14;

    // RSI crossover from oversold/overbought with strict trend confirmation
    const isBuy = prevRsi <= oversold && rsi > oversold && current.close > current.open;
    const isSell = prevRsi >= overbought && rsi < overbought && current.close < current.open;

    if (isBuy) {
      signals.push({
        timestamp: current.timestamp,
        type: 'BUY',
        price: current.close,
        size: 1.0,
        stopLoss: current.close - (atr * 1.5),
        takeProfit: current.close + (atr * 2.5)
      });
    } else if (isSell) {
      signals.push({
        timestamp: current.timestamp,
        type: 'SELL',
        price: current.close,
        size: 1.0,
        stopLoss: current.close + (atr * 1.5),
        takeProfit: current.close - (atr * 2.5)
      });
    }
  }

  return signals;
}