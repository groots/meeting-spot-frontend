/// <reference types="jest" />
import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import Home from '../page';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ user: null, token: null }),
}));

jest.mock('../components/ThemeToggle', () => ({
  __esModule: true,
  default: () => <button type="button">Theme</button>,
}));

describe('Home UI', () => {
  it('renders the main heading and value proposition', () => {
    render(<Home />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      /Find the perfect spot to meet in the middle/i
    );
  });

  it('renders the 60-second YouTube walkthrough video embed', () => {
    render(<Home />);
    const iframe = screen.getByTitle('Find a Meeting Spot — 60-second walkthrough');
    expect(iframe).toBeInTheDocument();
    expect(iframe).toHaveAttribute(
      'src',
      'https://www.youtube-nocookie.com/embed/G1phgjcgyok?rel=0&modestbranding=1'
    );
    expect(
      screen.getByText(/Watch the 60-second walkthrough/i)
    ).toBeInTheDocument();
  });
});
