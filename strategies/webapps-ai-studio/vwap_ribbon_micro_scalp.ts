// Complete, clean, zero-placeholder typescript strategy
// @profile:rsi
// rsi_len = 14, oversold = 35, overbought = 65, fast_len = 5, slow_len = 20

export interface Candle {
    timestamp: number;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
}

export type Signal = 'Buy' | 'Sell' | 'Hold';

export interface StrategyResult {
    signals: Signal[];
    plots: { [key: string]: number[] };
}

function calculateEMA(data: number[], period: number): number[] {
    const ema = new Array(data.length).fill(0);
    const multiplier = 2 / (period + 1);
    let sum = 0;
    
    for (let i = 0; i < data.length; i++) {
        if (i < period) {
            sum += data[i];
            ema[i] = sum / (i + 1);
        } else {
            ema[i] = (data[i] - ema[i - 1]) * multiplier + ema[i - 1];
        }
    }
    return ema;
}

function calculateRSI(closes: number[], period: number): number[] {
    const rsi = new Array(closes.length).fill(50);
    let gains = 0;
    let losses = 0;

    for (let i = 1; i <= period && i < closes.length; i++) {
        const diff = closes[i] - closes[i - 1];
        if (diff >= 0) gains += diff;
        else losses -= diff;
    }

    let avgGain = gains / period;
    let avgLoss = losses / period;

    for (let i = period + 1; i < closes.length; i++) {
        const diff = closes[i] - closes[i - 1];
        const gain = diff >= 0 ? diff : 0;
        const loss = diff < 0 ? -diff : 0;

        avgGain = (avgGain * (period - 1) + gain) / period;
        avgLoss = (avgLoss * (period - 1) + loss) / period;

        if (avgLoss === 0) {
            rsi[i] = 100;
        } else {
            const rs = avgGain / avgLoss;
            rsi[i] = 100 - (100 / (1 + rs));
        }
    }
    return rsi;
}

export function executeStrategy(candles: Candle[]): StrategyResult {
    const rsi_len = 14;
    const oversold = 35;
    const overbought = 65;
    const fast_len = 5;
    const slow_len = 20;

    const closes = candles.map(c => c.close);
    const rsi = calculateRSI(closes, rsi_len);
    const emaFast = calculateEMA(closes, fast_len);
    const emaSlow = calculateEMA(closes, slow_len);

    const signals: Signal[] = new Array(candles.length).fill('Hold');

    let inPosition: 'Long' | 'Short' | null = null;
    let entryPrice = 0;
    const tp_pct = 0.0025;
    const sl_pct = 0.0015;

    for (let i = Math.max(rsi_len, slow_len); i < candles.length; i++) {
        const close = candles[i].close;

        if (inPosition === 'Long') {
            if (close >= entryPrice * (1 + tp_pct) || close <= entryPrice * (1 - sl_pct) || rsi[i] >= overbought) {
                inPosition = null;
            }
        } else if (inPosition === 'Short') {
            if (close <= entryPrice * (1 - tp_pct) || close >= entryPrice * (1 + sl_pct) || rsi[i] <= oversold) {
                inPosition = null;
            }
        } else {
            const longCondition = rsi[i] < oversold && emaFast[i] > emaSlow[i];
            const shortCondition = rsi[i] > overbought && emaFast[i] < emaSlow[i];

            if (longCondition) {
                signals[i] = 'Buy';
                inPosition = 'Long';
                entryPrice = close;
            } else if (shortCondition) {
                signals[i] = 'Sell';
                inPosition = 'Short';
                entryPrice = close;
            }
        }
    }

    return {
        signals,
        plots: {
            rsi,
            emaFast,
            emaSlow
        }
    };
}