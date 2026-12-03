import React from "react";

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || "حدث خطأ غير متوقع في الواجهة.",
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="panel" role="alert">
          <h3>تعذر عرض هذه الشاشة</h3>
          <p>{this.state.message}</p>
          <button
            type="button"
            className="btn"
            onClick={() => this.setState({ hasError: false, message: "" })}
          >
            إعادة المحاولة
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
