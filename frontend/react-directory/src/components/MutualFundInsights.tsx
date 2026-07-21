import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { Loader2, Search } from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Brush,
  ReferenceLine,
} from 'recharts';

interface MutualFundScheme {
  schemeCode: number;
  schemeName: string;
}

interface MutualFundNavPoint {
  date: string;
  nav: string;
}

interface MutualFundDetailResponse {
  meta?: {
    scheme_code?: number;
    scheme_name?: string;
    scheme_category?: string;
    scheme_type?: string;
    fund_house?: string;
  };
  data: MutualFundNavPoint[];
}

interface ChartPoint {
  date: string;
  nav: number;
}

const SEARCH_THRESHOLD = 3;

export const MutualFundInsights: React.FC = () => {
  const [allSchemes, setAllSchemes] = useState<MutualFundScheme[]>([]);
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [isLoadingSchemes, setIsLoadingSchemes] = useState(false);
  const [schemeError, setSchemeError] = useState('');

  const [selectedScheme, setSelectedScheme] = useState<MutualFundScheme | null>(null);
  const [schemeDetail, setSchemeDetail] = useState<MutualFundDetailResponse | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [selectedDate, setSelectedDate] = useState('');
  const [range, setRange] = useState<'30D' | '90D' | '180D' | 'ALL'>('90D');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim().toLowerCase());
    }, 200);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const fetchSchemes = async () => {
      setIsLoadingSchemes(true);
      setSchemeError('');
      try {
        const response = await axios.get<MutualFundScheme[]>('https://api.mfapi.in/mf');
        setAllSchemes(response.data || []);
      } catch (error) {
        console.error('Failed to fetch mutual fund schemes', error);
        setSchemeError('Unable to fetch mutual fund list right now. Please try again.');
      } finally {
        setIsLoadingSchemes(false);
      }
    };

    void fetchSchemes();
  }, []);

  const matches = useMemo(() => {
    if (debouncedQuery.length < SEARCH_THRESHOLD) return [];
    return allSchemes
      .filter((scheme) => scheme.schemeName.toLowerCase().includes(debouncedQuery))
      .slice(0, 12);
  }, [allSchemes, debouncedQuery]);

  const shouldShowSuggestions =
    selectedScheme === null && debouncedQuery.length >= SEARCH_THRESHOLD && matches.length > 0;

  const chartData = useMemo<ChartPoint[]>(() => {
    if (!schemeDetail?.data?.length) return [];
    return schemeDetail.data
      .map((point) => ({
        date: point.date,
        nav: Number.parseFloat(point.nav),
      }))
      .filter((point) => Number.isFinite(point.nav))
      .reverse();
  }, [schemeDetail]);

  const rangeData = useMemo(() => {
    if (!chartData.length) return [];
    const selectedIndex = selectedDate ? chartData.findIndex((point) => point.date === selectedDate) : -1;
    const endIndex = selectedIndex >= 0 ? selectedIndex : chartData.length - 1;

    if (range === 'ALL') {
      return chartData.slice(0, endIndex + 1);
    }

    const size = range === '30D' ? 30 : range === '90D' ? 90 : 180;
    const startIndex = Math.max(0, endIndex - size + 1);
    return chartData.slice(startIndex, endIndex + 1);
  }, [chartData, range, selectedDate]);

  const yDomain = useMemo<[number, number]>(() => {
    if (!rangeData.length) return [0, 10];
    const values = rangeData.map((point) => point.nav);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const padding = Math.max((max - min) * 0.08, 0.05);
    return [Math.max(0, min - padding), max + padding];
  }, [rangeData]);

  const selectedDateNav = useMemo(() => {
    if (!selectedDate || !schemeDetail?.data) return null;
    const row = schemeDetail.data.find((point) => point.date === selectedDate);
    if (!row) return null;
    const parsed = Number.parseFloat(row.nav);
    return Number.isFinite(parsed) ? parsed : null;
  }, [selectedDate, schemeDetail]);

  const selectScheme = async (scheme: MutualFundScheme) => {
    setSelectedScheme(scheme);
    setQuery(scheme.schemeName);
    setDetailError('');
    setIsLoadingDetail(true);
    setSchemeDetail(null);
    setSelectedDate('');

    try {
      const response = await axios.get<MutualFundDetailResponse>(`https://api.mfapi.in/mf/${scheme.schemeCode}`);
      setSchemeDetail(response.data);
      if (response.data?.data?.length) {
        setSelectedDate(response.data.data[0].date);
      }
    } catch (error) {
      console.error('Failed to fetch scheme detail', error);
      setDetailError('Unable to fetch mutual fund details right now. Please try another scheme.');
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const clearSelection = () => {
    setSelectedScheme(null);
    setSchemeDetail(null);
    setDetailError('');
    setSelectedDate('');
    setRange('90D');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="glass-panel" style={{ padding: '24px' }}>
        <h2 style={{ margin: '0 0 12px', fontSize: '22px', color: '#0f172a' }}>Mutual Fund Intelligence</h2>
        <p style={{ margin: '0 0 16px', fontSize: '14px', color: '#64748b' }}>
          Search schemes (min 3 letters), select one, then inspect date-wise NAV with an interactive chart.
        </p>

        <div style={{ position: 'relative', maxWidth: '760px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              border: '1px solid #cbd5e1',
              borderRadius: '10px',
              padding: '10px 12px',
              background: '#ffffff',
            }}
          >
            <Search size={18} color="#64748b" />
            <input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                if (selectedScheme) {
                  setSelectedScheme(null);
                  setSchemeDetail(null);
                  setSelectedDate('');
                }
              }}
              placeholder="Type fund name (e.g. SBI, HDFC, Axis)"
              style={{
                border: 'none',
                outline: 'none',
                width: '100%',
                fontSize: '14px',
                color: '#0f172a',
                background: 'transparent',
              }}
            />
            {isLoadingSchemes && <Loader2 size={16} className="animate-spin" color="#64748b" />}
          </div>

          {shouldShowSuggestions && (
            <div
              style={{
                position: 'absolute',
                top: '48px',
                left: 0,
                right: 0,
                maxHeight: '280px',
                overflowY: 'auto',
                border: '1px solid #cbd5e1',
                borderRadius: '10px',
                background: '#ffffff',
                zIndex: 25,
                boxShadow: '0 10px 25px rgba(15, 23, 42, 0.1)',
              }}
            >
              {matches.map((scheme) => (
                <button
                  key={scheme.schemeCode}
                  type="button"
                  onClick={() => void selectScheme(scheme)}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    border: 'none',
                    background: '#ffffff',
                    padding: '12px 14px',
                    cursor: 'pointer',
                    borderBottom: '1px solid #f1f5f9',
                    color: '#0f172a',
                  }}
                >
                  <div style={{ fontSize: '13px', color: '#334155' }}>{scheme.schemeName}</div>
                  <div style={{ fontSize: '11px', color: '#94a3b8' }}>Code: {scheme.schemeCode}</div>
                </button>
              ))}
            </div>
          )}
        </div>

        {debouncedQuery.length > 0 && debouncedQuery.length < SEARCH_THRESHOLD && (
          <p style={{ marginTop: '10px', fontSize: '12px', color: '#94a3b8' }}>
            Type at least {SEARCH_THRESHOLD} letters to search.
          </p>
        )}

        {schemeError && (
          <div
            style={{
              marginTop: '12px',
              padding: '10px 12px',
              borderRadius: '8px',
              border: '1px solid #fecaca',
              background: '#fef2f2',
              color: '#b91c1c',
              fontSize: '13px',
            }}
          >
            {schemeError}
          </div>
        )}
      </div>

      {selectedScheme && (
        <div className="glass-panel" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '19px', color: '#0f172a' }}>
                {schemeDetail?.meta?.scheme_name || selectedScheme.schemeName}
              </h3>
              <p style={{ margin: '6px 0 0', fontSize: '12px', color: '#64748b' }}>Scheme Code: {selectedScheme.schemeCode}</p>
            </div>
            <button
              type="button"
              onClick={clearSelection}
              style={{
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                borderRadius: '8px',
                padding: '8px 10px',
                cursor: 'pointer',
                color: '#334155',
                fontSize: '12px',
              }}
            >
              Clear Selection
            </button>
          </div>

          {isLoadingDetail && (
            <div style={{ marginTop: '16px', display: 'flex', alignItems: 'center', gap: '10px', color: '#64748b' }}>
              <Loader2 size={16} className="animate-spin" />
              Fetching NAV details...
            </div>
          )}

          {detailError && (
            <div
              style={{
                marginTop: '12px',
                padding: '10px 12px',
                borderRadius: '8px',
                border: '1px solid #fecaca',
                background: '#fef2f2',
                color: '#b91c1c',
                fontSize: '13px',
              }}
            >
              {detailError}
            </div>
          )}

          {!isLoadingDetail && !detailError && schemeDetail?.data?.length ? (
            <div style={{ marginTop: '16px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: '10px',
                  border: '1px solid #e2e8f0',
                  borderRadius: '10px',
                  padding: '12px',
                  background: '#f8fafc',
                }}
              >
                <div style={{ fontSize: '13px', color: '#334155' }}>
                  <strong>Name:</strong> {schemeDetail.meta?.scheme_name || selectedScheme.schemeName}
                </div>
                <div style={{ fontSize: '13px', color: '#334155' }}>
                  <strong>Code:</strong> {schemeDetail.meta?.scheme_code || selectedScheme.schemeCode}
                </div>
                <div style={{ fontSize: '13px', color: '#334155' }}>
                  <strong>Category:</strong> {schemeDetail.meta?.scheme_category || 'N/A'}
                </div>
                <div style={{ fontSize: '13px', color: '#334155' }}>
                  <strong>Type:</strong> {schemeDetail.meta?.scheme_type || 'N/A'}
                </div>
                <div style={{ fontSize: '13px', color: '#334155' }}>
                  <strong>Fund House:</strong> {schemeDetail.meta?.fund_house || 'N/A'}
                </div>
                <div style={{ fontSize: '13px', color: '#334155' }}>
                  <strong>Latest NAV:</strong>{' '}
                  {schemeDetail.data[0]?.nav ? `₹${Number.parseFloat(schemeDetail.data[0].nav).toFixed(4)}` : 'N/A'}
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
                <label style={{ fontSize: '13px', color: '#334155' }}>
                  Date:{' '}
                  <select
                    value={selectedDate}
                    onChange={(event) => setSelectedDate(event.target.value)}
                    style={{
                      marginLeft: '6px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      padding: '7px 10px',
                      background: '#ffffff',
                    }}
                  >
                    {schemeDetail.data.map((point) => (
                      <option key={point.date} value={point.date}>
                        {point.date}
                      </option>
                    ))}
                  </select>
                </label>

                <div
                  style={{
                    padding: '8px 12px',
                    borderRadius: '8px',
                    background: '#eef2ff',
                    color: '#3730a3',
                    fontSize: '13px',
                    fontWeight: 600,
                  }}
                >
                  NAV ({selectedDate || 'N/A'}): {selectedDateNav !== null ? `₹${selectedDateNav.toFixed(4)}` : 'N/A'}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {(['30D', '90D', '180D', 'ALL'] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setRange(option)}
                    style={{
                      border: '1px solid #cbd5e1',
                      background: range === option ? '#dbeafe' : '#ffffff',
                      color: range === option ? '#1d4ed8' : '#334155',
                      borderRadius: '999px',
                      padding: '6px 10px',
                      fontSize: '12px',
                      cursor: 'pointer',
                    }}
                  >
                    {option}
                  </button>
                ))}
              </div>

              <div style={{ width: '100%', height: '380px' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={rangeData} margin={{ top: 8, right: 20, left: 4, bottom: 16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      dataKey="date"
                      tick={{ fill: '#64748b', fontSize: 11 }}
                      minTickGap={30}
                      tickLine={false}
                      axisLine={{ stroke: '#cbd5e1' }}
                    />
                    <YAxis
                      tick={{ fill: '#64748b', fontSize: 11 }}
                      tickLine={false}
                      axisLine={{ stroke: '#cbd5e1' }}
                      domain={yDomain}
                      tickFormatter={(value: number) => `₹${value.toFixed(1)}`}
                    />
                    <Tooltip
                      formatter={(value) => {
                        const navValue =
                          typeof value === 'number'
                            ? value
                            : Number.parseFloat(String(value ?? 0));
                        return [`₹${navValue.toFixed(4)}`, 'NAV'];
                      }}
                      contentStyle={{
                        border: '1px solid #cbd5e1',
                        borderRadius: '8px',
                        fontSize: '12px',
                        background: '#ffffff',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="nav"
                      stroke="#2563eb"
                      strokeWidth={2}
                      dot={false}
                      activeDot={{ r: 4 }}
                    />
                    {selectedDate && selectedDateNav !== null && (
                      <ReferenceLine
                        x={selectedDate}
                        stroke="#7c3aed"
                        strokeDasharray="4 4"
                        label={{
                          value: `Selected: ₹${selectedDateNav.toFixed(4)}`,
                          fill: '#7c3aed',
                          fontSize: 11,
                          position: 'top',
                        }}
                      />
                    )}
                    <Brush dataKey="date" height={20} stroke="#2563eb" travellerWidth={10} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
};
