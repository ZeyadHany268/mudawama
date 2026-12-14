import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * أي خطأ في الرسم مش المفروض يخلّي الشاشة بيضا.
 * بنوري المستخدم رسالة قصيرة، وبنعرض زرار يعيد تحميل التطبيق.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // بنسجّل الخطأ محلياً عشان نقدر نشوفه بعدين، من غير ما نبعت حاجة لأي مكان
    try {
      const key = 'mudawama:lastError';
      localStorage.setItem(key, JSON.stringify({ message: error.message, stack: error.stack, at: new Date().toISOString(), component: info.componentStack }));
    } catch {
      /* التخزين ممكن يكون مقفول */
    }
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div dir="rtl" style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 24, background: '#08090b', color: '#e8e8ea', fontFamily: 'system-ui, sans-serif', textAlign: 'center' }}>
        <div style={{ maxWidth: 340 }}>
          <p style={{ fontSize: 18, fontWeight: 600, marginBottom: 8 }}>حصلت مشكلة في العرض</p>
          <p style={{ fontSize: 14, opacity: 0.7, marginBottom: 20, lineHeight: 1.7 }}>
            بياناتك محفوظة على الجهاز. جرّب تحديث الصفحة، ولو المشكلة رجعت ابعتلنا آخر خطأ من الإعدادات.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{ padding: '10px 22px', borderRadius: 999, border: 'none', background: '#34d399', color: '#06281d', fontSize: 14, fontWeight: 600 }}
          >
            تحديث
          </button>
        </div>
      </div>
    );
  }
}
