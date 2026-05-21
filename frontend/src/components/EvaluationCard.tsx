import React, { useState } from 'react';
import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  BulbOutlined,
  RightOutlined,
  DownOutlined,
  StarFilled,
} from '@ant-design/icons';
import type { EvalResult } from '../services/api';

interface Props {
  result: EvalResult | null;
  loading: boolean;
}

const getScoreColor = (score: number) => {
  if (score >= 80) return 'text-green-600';
  if (score >= 60) return 'text-yellow-600';
  return 'text-orange-600';
};

const getScoreBg = (score: number) => {
  if (score >= 80) return 'bg-green-50 border-green-200';
  if (score >= 60) return 'bg-yellow-50 border-yellow-200';
  return 'bg-orange-50 border-orange-200';
};

const getBarColor = (score: number, max: number) => {
  const pct = score / max;
  if (pct >= 0.8) return 'bg-green-400';
  if (pct >= 0.5) return 'bg-yellow-400';
  return 'bg-orange-400';
};

const EvaluationCard: React.FC<Props> = ({ result, loading }) => {
  const [showRuleDetails, setShowRuleDetails] = useState(false);

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <div className="flex items-center justify-center gap-2 py-4">
          <div className="animate-spin w-5 h-5 border-2 border-brand-400 border-t-transparent rounded-full" />
          <span className="text-sm text-gray-400">AI正在评估文案质量...</span>
        </div>
      </div>
    );
  }

  if (!result) return null;

  const { total_score, dimensions, highlights, improvements, overall_comment, rule_details } = result;

  return (
    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
      {/* 头部：总分 + 总体评价 */}
      <div className={`px-5 py-4 border-b border-gray-100 ${getScoreBg(total_score)}`}>
        <div className="flex items-center gap-4">
          {/* 总分圆圈 */}
          <div className="flex-shrink-0 w-16 h-16 rounded-full bg-white shadow-sm flex items-center justify-center">
            <span className={`text-2xl font-bold ${getScoreColor(total_score)}`}>
              {total_score}
            </span>
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs text-gray-400 font-medium">AI质量评分</span>
              <span className={`text-xs px-1.5 py-0.5 rounded-full font-medium ${getScoreBg(total_score)}`}>
                {total_score >= 80 ? '优秀' : total_score >= 60 ? '良好' : '待改进'}
              </span>
            </div>
            <p className="text-sm text-gray-600 leading-snug">{overall_comment}</p>
          </div>
        </div>
      </div>

      {/* 5维度评分 */}
      <div className="px-5 py-3 border-b border-gray-100">
        <p className="text-xs text-gray-400 mb-2 font-medium">各维度评分</p>
        <div className="space-y-2">
          {dimensions.map((d) => (
            <div key={d.id}>
              <div className="flex items-center justify-between text-xs mb-0.5">
                <span className="text-gray-600">{d.name}</span>
                <span className={`font-medium ${getScoreColor((d.score / d.max) * 100)}`}>
                  {d.score}/{d.max}
                </span>
              </div>
              <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${getBarColor(d.score, d.max)}`}
                  style={{ width: `${(d.score / d.max) * 100}%` }}
                />
              </div>
              <p className="text-xs text-gray-400 mt-0.5 leading-relaxed">{d.reason}</p>
            </div>
          ))}
        </div>
      </div>

      {/* 亮点 */}
      {highlights.length > 0 && (
        <div className="px-5 py-3 border-b border-gray-100">
          <p className="text-xs text-gray-400 mb-1.5 font-medium flex items-center gap-1">
            <CheckCircleOutlined className="text-green-500" /> 亮点
          </p>
          <ul className="space-y-1">
            {highlights.map((h, i) => (
              <li key={i} className="text-xs text-gray-600 flex items-start gap-1.5">
                <span className="text-green-500 mt-0.5 flex-shrink-0">✓</span>
                {h}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* 改进建议 */}
      {improvements.length > 0 && (
        <div className="px-5 py-3 border-b border-gray-100">
          <p className="text-xs text-gray-400 mb-1.5 font-medium flex items-center gap-1">
            <BulbOutlined className="text-yellow-500" /> 改进建议
          </p>
          <ul className="space-y-1">
            {improvements.map((imp, i) => (
              <li key={i} className="text-xs text-gray-600 flex items-start gap-1.5">
                <span className="text-yellow-500 mt-0.5 flex-shrink-0">→</span>
                {imp}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* 规则评分详情（可折叠） */}
      {rule_details.length > 0 && (
        <div>
          <button
            onClick={() => setShowRuleDetails(!showRuleDetails)}
            className="w-full px-5 py-2 flex items-center justify-between text-xs text-gray-400 hover:text-gray-600 transition"
          >
            <span>规则检查详情</span>
            {showRuleDetails ? <DownOutlined /> : <RightOutlined />}
          </button>
          {showRuleDetails && (
            <div className="px-5 pb-3 space-y-1">
              {rule_details.map((d, i) => (
                <div key={i} className="flex items-start gap-2 text-xs">
                  {d.status === 'pass' ? (
                    <CheckCircleOutlined className="text-green-500 mt-0.5" />
                  ) : d.status === 'warning' ? (
                    <CloseCircleOutlined className="text-orange-500 mt-0.5" />
                  ) : (
                    <BulbOutlined className="text-blue-400 mt-0.5" />
                  )}
                  <span className="text-gray-500">{d.msg}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default EvaluationCard;
